import re
from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.api.deps import require_staff_or_admin
from app.models.user import User
from app.models.guest import Guest
from app.models.admission import Admission
from app.models.finance import FeeReceipt, AccountTransaction
from app.schemas.finance import FeeReceiptCreate, FeeReceiptResponse, FeeReceiptUpdate
from app.utils.billing import calculate_cycle_for_date, calculate_billing_period

router = APIRouter(prefix="/fee-receipts", tags=["Fee Receipts"])


def _receipt_number_exists(db: Session, candidate: str) -> bool:
    return (
        db.query(FeeReceipt.id).filter(FeeReceipt.receipt_no == candidate).first() is not None
        or db.query(AccountTransaction.id).filter(AccountTransaction.reference_no == candidate).first() is not None
    )


def generate_receipt_number(db: Session) -> str:
    pattern = re.compile(r"^\d+$")
    max_num = 999

    existing_receipt_nos = db.query(FeeReceipt.receipt_no).all()
    existing_tx_refs = db.query(AccountTransaction.reference_no).all()
    for (val,) in existing_receipt_nos + existing_tx_refs:
        if val:
            cleaned = val.strip()
            if pattern.match(cleaned):
                max_num = max(max_num, int(cleaned))

    next_num = max(1000, max_num + 1)
    candidate = str(next_num)
    while _receipt_number_exists(db, candidate):
        next_num += 1
        candidate = str(next_num)
    return candidate


def serialize_receipt(r: FeeReceipt, db: Session) -> FeeReceiptResponse:
    # Resolve room number and package if active admission exists
    adm = r.admission
    if not adm and r.guest_id:
        adm = db.query(Admission).filter(
            Admission.guest_id == r.guest_id,
            Admission.status == "Active"
        ).first()

    room_num = r.manual_room or (adm.room.room_number if (adm and adm.room) else None)
    pkg_name = adm.package.name if (adm and adm.package) else None
    resolved_guest_name = r.guest_name or (r.guest.name if r.guest else None)

    # Derive dynamic billing period if missing on legacy receipt
    period_start = r.period_start
    period_end = r.period_end
    if not period_start and adm and adm.admission_date:
        calc_start, calc_end, _ = calculate_cycle_for_date(adm.admission_date, r.date)
        period_start = calc_start
        period_end = calc_end
    elif not period_start and r.date:
        calc_start, calc_end, _ = calculate_billing_period(r.date, r.date.day)
        period_start = calc_start
        period_end = calc_end

    return FeeReceiptResponse(
        id=r.id,
        receipt_no=r.receipt_no,
        guest_id=r.guest_id,
        guest_name=resolved_guest_name,
        manual_room=r.manual_room,
        admission_id=r.admission_id or (adm.id if adm else None),
        date=r.date,
        fee_type=r.fee_type,
        amount=r.amount,
        discount=r.discount,
        paid_amount=r.paid_amount,
        balance_amount=r.balance_amount,
        payment_mode=r.payment_mode,
        payment_reference=r.payment_reference,
        period_start=period_start,
        period_end=period_end,
        remarks=r.remarks,
        created_at=r.created_at,
        guest=r.guest,
        room_number=room_num,
        package_name=pkg_name,
    )


@router.get("", response_model=List[FeeReceiptResponse])
def get_fee_receipts(
    guest_id: Optional[int] = None,
    payment_mode: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff_or_admin)
):
    query = db.query(FeeReceipt)
    if guest_id:
        query = query.filter(FeeReceipt.guest_id == guest_id)
    if payment_mode:
        query = query.filter(FeeReceipt.payment_mode == payment_mode)
    records = query.order_by(FeeReceipt.date.desc(), FeeReceipt.id.desc()).all()
    return [serialize_receipt(r, db) for r in records]


@router.get("/next-number")
def get_next_receipt_number(
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff_or_admin)
):
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    return {"receipt_no": generate_receipt_number(db)}


@router.get("/{receipt_id}", response_model=FeeReceiptResponse)
def get_fee_receipt(
    receipt_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff_or_admin)
):
    receipt = db.query(FeeReceipt).filter(FeeReceipt.id == receipt_id).first()
    if not receipt:
        raise HTTPException(status_code=404, detail="Fee receipt not found")
    return serialize_receipt(receipt, db)


@router.put("/{receipt_id}", response_model=FeeReceiptResponse)
def update_fee_receipt(
    receipt_id: int,
    receipt_in: FeeReceiptUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff_or_admin)
):
    receipt = db.query(FeeReceipt).filter(FeeReceipt.id == receipt_id).first()
    if not receipt:
        raise HTTPException(status_code=404, detail="Fee receipt not found")

    old_receipt_no = receipt.receipt_no
    update_data = receipt_in.model_dump(exclude_unset=True)

    # Validate unique receipt_no if edited
    if "receipt_no" in update_data:
        new_no = (update_data["receipt_no"] or "").strip()
        if not new_no:
            raise HTTPException(status_code=400, detail="Receipt number cannot be empty")
        if new_no != old_receipt_no:
            dup = db.query(FeeReceipt).filter(
                FeeReceipt.receipt_no == new_no,
                FeeReceipt.id != receipt_id
            ).first()
            if dup:
                raise HTTPException(status_code=400, detail=f"Receipt number {new_no} already exists")
        update_data["receipt_no"] = new_no

    for field, val in update_data.items():
        setattr(receipt, field, val)

    # Sync existing ledger entry in place (never create duplicate ledger rows)
    tx = db.query(AccountTransaction).filter(AccountTransaction.reference_no == old_receipt_no).first()
    if tx:
        resolved_name = (receipt.guest_name or "").strip() or (receipt.guest.name if receipt.guest else "Manual Entry")
        tx.date = receipt.date
        tx.amount = receipt.paid_amount
        tx.payment_channel = "Bank" if receipt.payment_mode in ["Bank", "UPI", "Card"] else "Cash"
        tx.reference_no = receipt.receipt_no
        tx.particulars = f"{receipt.fee_type} from {resolved_name} (Receipt #{receipt.receipt_no})"
        if receipt.guest_id is None:
            tx.transaction_type = "Plain"
            tx.guest_id = None

    db.commit()
    db.refresh(receipt)
    return serialize_receipt(receipt, db)


@router.post("", response_model=FeeReceiptResponse, status_code=status.HTTP_201_CREATED)
def create_fee_receipt(
    receipt_in: FeeReceiptCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_staff_or_admin)
):
    guest = None
    if receipt_in.guest_id is not None:
        guest = db.query(Guest).filter(Guest.id == receipt_in.guest_id).first()
        if not guest:
            raise HTTPException(status_code=404, detail="Guest not found")

    resolved_guest_name = (receipt_in.guest_name or "").strip() or (guest.name if guest else "")
    if not resolved_guest_name:
        raise HTTPException(status_code=400, detail="Please select a resident or enter a resident name")

    clean_fee_type = (receipt_in.fee_type or "").strip() or "Hostel Accommodation Fee"
    clean_manual_room = (receipt_in.manual_room or "").strip() or None

    # Calculate paid and balance amounts
    paid = receipt_in.paid_amount if receipt_in.paid_amount is not None else (receipt_in.amount - receipt_in.discount)
    balance = receipt_in.balance_amount

    # Resolve active admission if not explicitly passed
    adm = None
    if receipt_in.admission_id:
        adm = db.query(Admission).filter(Admission.id == receipt_in.admission_id).first()
    if not adm and guest:
        adm = db.query(Admission).filter(
            Admission.guest_id == guest.id,
            Admission.status == "Active"
        ).first()

    period_start = receipt_in.period_start
    period_end = receipt_in.period_end

    # If billing period is not explicitly provided, calculate dynamic cycle based on guest check-in date
    if not period_start or not period_end:
        if adm and adm.admission_date:
            calc_start, calc_end, _ = calculate_cycle_for_date(adm.admission_date, receipt_in.date)
            period_start = period_start or calc_start
            period_end = period_end or calc_end
        else:
            calc_start, calc_end, _ = calculate_billing_period(receipt_in.date, receipt_in.date.day)
            period_start = period_start or calc_start
            period_end = period_end or calc_end

    pay_channel = "Bank" if receipt_in.payment_mode in ["Bank", "UPI", "Card"] else "Cash"
    last_error: Optional[Exception] = None

    for _ in range(5):
        try:
            # Serialize concurrent receipt number generation inside PostgreSQL transactions
            if db.bind and db.bind.dialect.name == "postgresql":
                db.execute(text("SELECT pg_advisory_xact_lock(904210)"))

            receipt_no = generate_receipt_number(db)

            receipt = FeeReceipt(
                receipt_no=receipt_no,
                guest_id=guest.id if guest else None,
                guest_name=resolved_guest_name,
                manual_room=clean_manual_room,
                admission_id=receipt_in.admission_id or (adm.id if adm else None),
                date=receipt_in.date,
                fee_type=clean_fee_type,
                amount=receipt_in.amount,
                discount=receipt_in.discount,
                paid_amount=paid,
                balance_amount=balance,
                payment_mode=receipt_in.payment_mode,
                payment_reference=receipt_in.payment_reference,
                period_start=period_start,
                period_end=period_end,
                remarks=receipt_in.remarks
            )
            db.add(receipt)
            db.flush()

            # Automatically create an Account Transaction for this receipt (Income = Cr)
            tx = AccountTransaction(
                date=receipt_in.date,
                transaction_type="Guest" if guest else "Plain",
                guest_id=guest.id if guest else None,
                particulars=f"{clean_fee_type} from {resolved_guest_name} (Receipt #{receipt_no})",
                amount=paid,
                payment_channel=pay_channel,
                entry_type="Cr",
                reference_no=receipt_no
            )
            db.add(tx)

            db.commit()
            db.refresh(receipt)
            return serialize_receipt(receipt, db)
        except IntegrityError as exc:
            db.rollback()
            last_error = exc
            continue

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Could not allocate a unique receipt number due to concurrent requests. Please retry."
    ) from last_error
