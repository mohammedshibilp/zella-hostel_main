import React, { useEffect, useState, useRef } from 'react';
import { feeReceiptService } from '../../services/feeReceiptService';
import { guestService } from '../../services/guestService';
import { FeeReceipt, Guest } from '../../types';
import { DataTable, Column } from '../../components/DataTable';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { Input } from '../../components/Input';
import { Select } from '../../components/Select';
import { Card } from '../../components/Card';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ZellaHostelSeal } from '../../components/ZellaHostelSeal';
import zellaReceiptLogo from '../../assets/zella_receipt_logo.png';
import {
  preloadReceiptAssets,
  loadEmbeddedLogoDataUrl,
  getCachedReceiptPdf,
  getOrGenerateReceiptPdf,
  invalidateReceiptPdfCache,
  downloadReceiptPdfBlob,
} from '../../utils/receiptPdfService';
import {
  calculateBillingPeriod,
  getCycleForDate,
  formatDateDDMMYYYY,
  getTodayISTISODate,
} from '../../utils/billing';
import {
  Plus,
  Receipt,
  Printer,
  Download,
  Calendar,
  Clock,
  MapPin,
  Mail,
  Phone,
  Edit3,
  FileEdit,
  Search,
  ChevronDown,
  Check,
  RotateCcw,
  Save,
  Loader2,
  Pencil,
  X,
} from 'lucide-react';

const WhatsAppSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.04 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 14.99 3.81 13.47 3.81 11.91C3.81 7.37 7.5 3.67 12.05 3.67M9.11 7.44C8.94 7.44 8.68 7.5 8.46 7.74C8.24 7.98 7.63 8.55 7.63 9.71C7.63 10.87 8.48 11.99 8.6 12.15C8.72 12.31 10.23 14.78 12.62 15.71C14.61 16.48 15.01 16.33 15.45 16.29C15.89 16.25 16.86 15.71 17.06 15.15C17.26 14.59 17.26 14.11 17.2 14.01C17.14 13.91 16.98 13.85 16.72 13.72C16.46 13.59 15.22 12.98 14.99 12.9C14.76 12.82 14.59 12.78 14.43 13.02C14.26 13.26 13.78 13.85 13.63 14.01C13.49 14.17 13.34 14.2 13.08 14.07C12.82 13.94 11.99 13.67 11 12.79C10.23 12.1 9.71 11.25 9.56 10.99C9.41 10.73 9.54 10.59 9.67 10.46C9.79 10.34 9.94 10.15 10.07 10C10.2 9.85 10.25 9.74 10.33 9.57C10.41 9.41 10.37 9.27 10.31 9.15C10.25 9.03 9.75 7.82 9.55 7.32C9.35 6.84 9.14 6.91 8.98 6.91C8.83 6.91 8.68 6.91 8.53 6.91L9.11 7.44Z" />
  </svg>
);

export const FeeReceiptsPage: React.FC = () => {
  const [receipts, setReceipts] = useState<FeeReceipt[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState<boolean>(false);
  const [isManualDraft, setIsManualDraft] = useState<boolean>(false);
  const [isEditingReceipt, setIsEditingReceipt] = useState<boolean>(false);
  const [manualBaseReceiptNo, setManualBaseReceiptNo] = useState<string>('');
  const [selectedReceipt, setSelectedReceipt] = useState<FeeReceipt | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSavingReceipt, setIsSavingReceipt] = useState<boolean>(false);
  const [loadingActionKey, setLoadingActionKey] = useState<string | null>(null);
  const [pendingShareTarget, setPendingShareTarget] = useState<{
    receiptKey: string;
    signature: string;
    guestName: string;
    filename: string;
  } | null>(null);
  const [isResidentDropdownOpen, setIsResidentDropdownOpen] = useState<boolean>(false);
  const [residentSearch, setResidentSearch] = useState<string>('');
  const [previewScale, setPreviewScale] = useState<number>(1);
  const [embeddedLogoSrc, setEmbeddedLogoSrc] = useState<string>(zellaReceiptLogo);

  const [receiptEditState, setReceiptEditState] = useState({
    guestName: '',
    roomNo: '',
    receiptNo: '',
    receiptDate: '',
    description: '',
    amount: '',
    paymentMode: 'UPI',
    transactionDate: '',
    refundPolicyTitle: 'REFUND POLICY',
    refundPolicyText:
      'Refund Policies and Accommodation Charges are Determined Based on the Fee Structure Outlined within Specific Packages. We Ensure Transparency in all terms and Conditions. No Refunds will be issued for Stays of 20 days or more!',
    feeStructureTitle: 'FEE STRUCTURE',
    showSealAndSignature: false,
    redAccent: true,
  });

  const receiptPrintRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const previewScaleWrapperRef = useRef<HTMLDivElement>(null);
  const residentDropdownRef = useRef<HTMLDivElement>(null);
  const saveInFlightRef = useRef<boolean>(false);
  const actionInFlightRef = useRef<string | null>(null);

  const currentReceiptKey = selectedReceipt
    ? `receipt:${selectedReceipt.id}`
    : `manual-draft:${manualBaseReceiptNo || receiptEditState.receiptNo || 'new'}`;

  const currentPdfSignature = JSON.stringify({
    receiptKey: currentReceiptKey,
    receiptEditState,
  });

  useEffect(() => {
    preloadReceiptAssets();
    loadEmbeddedLogoDataUrl()
      .then((dataUrl) => {
        if (dataUrl) setEmbeddedLogoSrc(dataUrl);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setPendingShareTarget((prev) =>
      prev && (prev.receiptKey !== currentReceiptKey || prev.signature !== currentPdfSignature)
        ? null
        : prev
    );
  }, [currentReceiptKey, currentPdfSignature]);

  const [formData, setFormData] = useState({
    guest_id: '',
    date: getTodayISTISODate(),
    fee_type: 'Hostel Accommodation Fee',
    amount: '',
    discount: '0',
    paid_amount: '',
    balance_amount: '0',
    payment_mode: 'UPI',
    payment_reference: '',
    period_start: getTodayISTISODate(),
    period_end: '',
    remarks: '',
  });

  const { success, error: toastError, info } = useToast();
  const { isStaff } = useAuth();
  const canEditSavedReceipt = isStaff;

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [recData, guestData] = await Promise.all([
        feeReceiptService.getReceipts(),
        guestService.getGuests({ status_filter: 'Active' }),
      ]);
      setReceipts(recData);
      setGuests(guestData);
    } catch (err) {
      toastError('Failed to load fee receipts');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Close searchable resident dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (residentDropdownRef.current && !residentDropdownRef.current.contains(e.target as Node)) {
        setIsResidentDropdownOpen(false);
      }
    };
    if (isResidentDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isResidentDropdownOpen]);

  // Responsive visual scaling for the 688px receipt preview on narrow screens (does not affect PDF output)
  useEffect(() => {
    if (!isReceiptModalOpen) return;
    const updateScale = () => {
      const container = previewContainerRef.current;
      if (!container) return;
      const availableWidth = container.clientWidth - 16;
      if (availableWidth > 0 && availableWidth < 688) {
        setPreviewScale(Math.max(0.35, availableWidth / 688));
      } else {
        setPreviewScale(1);
      }
    };
    updateScale();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScale) : null;
    if (observer && previewContainerRef.current) {
      observer.observe(previewContainerRef.current);
    }
    window.addEventListener('resize', updateScale);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [isReceiptModalOpen]);

  // Ensure selectedReceipt has complete guest details if lazy-loaded
  useEffect(() => {
    if (
      selectedReceipt &&
      (!selectedReceipt.guest || !selectedReceipt.guest.contact_no) &&
      selectedReceipt.guest_id
    ) {
      guestService
        .getGuest(selectedReceipt.guest_id)
        .then((fullGuest) => {
          if (fullGuest && fullGuest.contact_no) {
            setSelectedReceipt((prev) =>
              prev && prev.id === selectedReceipt.id ? { ...prev, guest: fullGuest } : prev
            );
          }
        })
        .catch(() => {});
    }
  }, [selectedReceipt?.id]);

  const stripRoomPrefix = (raw: string): string => {
    return raw.trim().replace(/^room(?:\s*no\.?)?\s*[:.\-]?\s*/i, '').trim();
  };

  const formatRoomNoWithPrefix = (raw: string): string => {
    const cleaned = stripRoomPrefix(raw);
    if (!cleaned) return '';
    return `ROOM NO : ${cleaned}`;
  };

  const resolveReceiptRoomLabel = (rec: FeeReceipt): string => {
    const targetGuest = rec.guest;
    const room = rec.room_number || rec.manual_room || targetGuest?.room_number;
    const bed = targetGuest?.bed_number;
    if (!room) return '';
    const cleanedRoom = stripRoomPrefix(room);
    if (!cleanedRoom) return '';
    if (bed && bed !== 'Not Assigned' && !/\bbed\b/i.test(cleanedRoom)) {
      return `${cleanedRoom} - BED ${bed}`;
    }
    return cleanedRoom;
  };

  const formatGuestRoomBed = (guest?: Guest | null): string => {
    if (!guest?.room_number) return '';
    return guest.bed_number && guest.bed_number !== 'Not Assigned'
      ? `Room ${guest.room_number} • Bed ${guest.bed_number}`
      : `Room ${guest.room_number}`;
  };

  const parseInputDateToISO = (input: string): string | null => {
    const trimmed = input.trim();
    if (!trimmed) return null;

    // Match YYYY-MM-DD
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
      const y = parseInt(isoMatch[1], 10);
      const m = parseInt(isoMatch[2], 10);
      const d = parseInt(isoMatch[3], 10);
      const check = new Date(y, m - 1, d);
      if (check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d) {
        return trimmed;
      }
      return null;
    }

    // Match DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmyMatch) {
      const d = parseInt(dmyMatch[1], 10);
      const m = parseInt(dmyMatch[2], 10);
      const y = parseInt(dmyMatch[3], 10);
      const check = new Date(y, m - 1, d);
      if (check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
      return null;
    }
    return null;
  };

  const normalizePaymentModeForApi = (mode: string): 'Cash' | 'UPI' | 'Bank' | 'Card' => {
    const upper = (mode || '').toUpperCase();
    if (upper.includes('UPI')) return 'UPI';
    if (upper.includes('BANK')) return 'Bank';
    if (upper.includes('CARD')) return 'Card';
    return 'Cash';
  };

  const extractSavedTransactionDate = (remarks?: string | null): string | null => {
    if (!remarks) return null;
    const match = remarks.match(/Transaction Date:\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})/i);
    return match ? match[1] : null;
  };

  const buildStateFromReceipt = (rec: FeeReceipt) => {
    const targetGuest = rec.guest;
    const rawGuestName = rec.guest_name || targetGuest?.name || 'NAME';
    const roomStr = resolveReceiptRoomLabel(rec);
    const defaultDesc = rec.fee_type || 'July Month Rent';
    const defaultAmt = (rec.paid_amount ?? rec.amount ?? 0).toLocaleString('en-IN');
    const recDate = formatDateDMY(rec.date) || formatDateDMY(getTodayISTISODate());
    const txDate = extractSavedTransactionDate(rec.remarks) || recDate;

    return {
      guestName: rawGuestName,
      roomNo: roomStr,
      receiptNo: rec.receipt_no || '1000',
      receiptDate: recDate,
      description: defaultDesc,
      amount: defaultAmt,
      paymentMode:
        rec.payment_mode === 'Bank' || rec.payment_mode === 'Card'
          ? 'UPI'
          : rec.payment_mode || 'Cash',
      transactionDate: txDate,
      refundPolicyTitle: 'REFUND POLICY',
      refundPolicyText:
        'Refund Policies and Accommodation Charges are Determined Based on the Fee Structure Outlined within Specific Packages. We Ensure Transparency in all terms and Conditions. No Refunds will be issued for Stays of 20 days or more!',
      feeStructureTitle: 'FEE STRUCTURE',
      showSealAndSignature: false,
      redAccent: true,
    };
  };

  // Synchronize receipt editor state whenever an existing receipt is opened (read-only)
  useEffect(() => {
    if (selectedReceipt && !isManualDraft) {
      setReceiptEditState(buildStateFromReceipt(selectedReceipt));
    }
  }, [selectedReceipt?.id, selectedReceipt?.guest?.id, isManualDraft]);

  const computeFallbackNextReceiptNo = (): string => {
    let maxNum = 999;
    receipts.forEach((r) => {
      const val = (r.receipt_no || '').trim();
      if (/^\d+$/.test(val)) {
        const parsed = parseInt(val, 10);
        if (!isNaN(parsed)) {
          maxNum = Math.max(maxNum, parsed);
        }
      }
    });
    const nextNum = Math.max(1000, maxNum + 1);
    return String(nextNum);
  };

  const handleOpenExistingReceipt = (item: FeeReceipt) => {
    setIsManualDraft(false);
    setIsEditingReceipt(false);
    setSelectedReceipt(item);
    setIsReceiptModalOpen(true);
  };

  const handleOpenManualReceipt = async () => {
    const todayISTISO = getTodayISTISODate();
    const todayISTDMY = formatDateDMY(todayISTISO);
    let nextReceiptNo = computeFallbackNextReceiptNo();

    try {
      nextReceiptNo = await feeReceiptService.getNextReceiptNumber();
    } catch (err) {
      console.warn('Could not fetch next receipt number from server, using local estimate:', err);
    }

    setSelectedReceipt(null);
    setIsManualDraft(true);
    setIsEditingReceipt(false);
    setManualBaseReceiptNo(nextReceiptNo);
    setReceiptEditState({
      guestName: '',
      roomNo: '',
      receiptNo: nextReceiptNo,
      receiptDate: todayISTDMY,
      description: '',
      amount: '',
      paymentMode: 'UPI',
      transactionDate: todayISTDMY,
      refundPolicyTitle: 'REFUND POLICY',
      refundPolicyText:
        'Refund Policies and Accommodation Charges are Determined Based on the Fee Structure Outlined within Specific Packages. We Ensure Transparency in all terms and Conditions. No Refunds will be issued for Stays of 20 days or more!',
      feeStructureTitle: 'FEE STRUCTURE',
      showSealAndSignature: false,
      redAccent: true,
    });
    setIsReceiptModalOpen(true);
  };

  const handleCloseReceiptModal = () => {
    setIsReceiptModalOpen(false);
    setIsManualDraft(false);
    setIsEditingReceipt(false);
    setSelectedReceipt(null);
  };

  const handleStartEditReceipt = () => {
    if (isManualDraft || !selectedReceipt || !canEditSavedReceipt) return;
    setIsEditingReceipt(true);
  };

  const handleCancelReceiptEdit = () => {
    if (selectedReceipt) {
      setReceiptEditState(buildStateFromReceipt(selectedReceipt));
    }
    setIsEditingReceipt(false);
    setPendingShareTarget(null);
  };

  const handleSaveReceiptEdits = async () => {
    if (saveInFlightRef.current || isSavingReceipt) return;
    if (!isManualDraft && (!selectedReceipt || !isEditingReceipt)) return;

    const cleanName = receiptEditState.guestName.trim();
    const cleanDesc = receiptEditState.description.trim();
    const cleanRoom = receiptEditState.roomNo.trim();
    const cleanReceiptNo = receiptEditState.receiptNo.trim();
    const parsedAmount = parseFloat(receiptEditState.amount.replace(/,/g, '').trim());
    const parsedReceiptISO = isManualDraft
      ? getTodayISTISODate()
      : parseInputDateToISO(receiptEditState.receiptDate);
    const parsedTxISO = parseInputDateToISO(receiptEditState.transactionDate);

    if (!cleanName) {
      toastError('Please enter Resident Name before saving.');
      return;
    }
    if (!cleanDesc) {
      toastError('Please enter Description before saving.');
      return;
    }
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      toastError('Please enter a valid Amount Collected greater than ₹0.');
      return;
    }
    if (!cleanReceiptNo) {
      toastError('Please enter a Receipt No.');
      return;
    }
    if (!parsedReceiptISO) {
      toastError('Please enter a valid Receipt Date (DD/MM/YYYY).');
      return;
    }
    if (!parsedTxISO) {
      toastError('Please enter a valid Transaction Date (DD/MM/YYYY).');
      return;
    }

    const normalizedMode = normalizePaymentModeForApi(receiptEditState.paymentMode);

    saveInFlightRef.current = true;
    setIsSavingReceipt(true);
    try {
      if (isManualDraft) {
        const createPayload = {
          guest_id: null,
          guest_name: cleanName,
          manual_room: cleanRoom || null,
          date: parsedReceiptISO,
          fee_type: cleanDesc,
          amount: parsedAmount,
          discount: 0,
          paid_amount: parsedAmount,
          balance_amount: 0,
          payment_mode: normalizedMode,
          remarks:
            parsedTxISO !== parsedReceiptISO
              ? `Transaction Date: ${receiptEditState.transactionDate.trim()}`
              : null,
        };

        const created = await feeReceiptService.createReceipt(createPayload);
        invalidateReceiptPdfCache(currentReceiptKey);
        invalidateReceiptPdfCache(`receipt:${created.id}`);
        setSelectedReceipt(created);
        setIsManualDraft(false);
        setIsEditingReceipt(false);
        setReceiptEditState(buildStateFromReceipt(created));
        setReceipts((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
        void loadData();
        success(`Manual receipt ${created.receipt_no} saved successfully!`, 'Receipt Saved');
      } else if (selectedReceipt) {
        const savedDateISO = parseInputDateToISO(selectedReceipt.date) || parsedReceiptISO;
        const updatePayload: Partial<FeeReceipt> = {
          guest_name: cleanName,
          fee_type: cleanDesc,
          paid_amount: parsedAmount,
          payment_mode: normalizedMode,
        };
        if (!selectedReceipt.guest_id || cleanRoom !== resolveReceiptRoomLabel(selectedReceipt)) {
          updatePayload.manual_room = cleanRoom || null;
        }
        if (!selectedReceipt.guest_id) {
          updatePayload.amount = parsedAmount;
        }
        if (parsedTxISO !== savedDateISO) {
          updatePayload.remarks = `Transaction Date: ${receiptEditState.transactionDate.trim()}`;
        } else if (extractSavedTransactionDate(selectedReceipt.remarks)) {
          updatePayload.remarks = null;
        }

        const updated = await feeReceiptService.updateReceipt(selectedReceipt.id, updatePayload);
        invalidateReceiptPdfCache(currentReceiptKey);
        invalidateReceiptPdfCache(`receipt:${updated.id}`);
        setSelectedReceipt((prev) => (prev ? { ...prev, ...updated } : prev));
        setReceipts((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
        setIsEditingReceipt(false);
        success('Receipt customization saved successfully!', 'Saved');
      }
    } catch (err: any) {
      console.warn('Failed to save receipt:', err);
      toastError(
        err?.response?.data?.detail ||
          (isManualDraft
            ? 'Failed to save manual receipt to database. Please try again.'
            : 'Could not save to database. Please try again.')
      );
    } finally {
      saveInFlightRef.current = false;
      setIsSavingReceipt(false);
    }
  };

  const handleResetReceiptEdits = () => {
    if (isManualDraft) {
      const todayISTDMY = formatDateDMY(getTodayISTISODate());
      setReceiptEditState({
        guestName: '',
        roomNo: '',
        receiptNo: manualBaseReceiptNo || receiptEditState.receiptNo,
        receiptDate: todayISTDMY,
        description: '',
        amount: '',
        paymentMode: 'UPI',
        transactionDate: todayISTDMY,
        refundPolicyTitle: 'REFUND POLICY',
        refundPolicyText:
          'Refund Policies and Accommodation Charges are Determined Based on the Fee Structure Outlined within Specific Packages. We Ensure Transparency in all terms and Conditions. No Refunds will be issued for Stays of 20 days or more!',
        feeStructureTitle: 'FEE STRUCTURE',
        showSealAndSignature: false,
        redAccent: true,
      });
      success('Manual receipt fields cleared.');
      return;
    }

    if (!selectedReceipt) return;
    setReceiptEditState(buildStateFromReceipt(selectedReceipt));
    success('Receipt fields restored to original database values.');
  };

  const handleResidentChange = (guestId: string) => {
    const selectedGuest = guests.find((g) => g.id.toString() === guestId);
    let amountVal = '';
    let periodStart = formData.date;
    let periodEnd = '';

    if (selectedGuest) {
      if (selectedGuest.monthly_fee && selectedGuest.monthly_fee > 0) {
        amountVal = selectedGuest.monthly_fee.toString();
      } else if (selectedGuest.agreed_rent && selectedGuest.agreed_rent > 0) {
        amountVal = selectedGuest.agreed_rent.toString();
      }

      if (selectedGuest.admission_date) {
        const cycle = getCycleForDate(selectedGuest.admission_date, formData.date);
        periodStart = cycle.periodStart;
        periodEnd = cycle.periodEnd;
      } else if (selectedGuest.current_period_start && selectedGuest.current_period_end) {
        periodStart = selectedGuest.current_period_start;
        periodEnd = selectedGuest.current_period_end;
      } else {
        const cycle = calculateBillingPeriod(formData.date);
        periodStart = cycle.periodStart;
        periodEnd = cycle.periodEnd;
      }
    }

    setFormData((prev) => {
      const disc = parseFloat(prev.discount) || 0;
      const amt = parseFloat(amountVal) || 0;
      const net = Math.max(0, amt - disc);
      return {
        ...prev,
        guest_id: guestId,
        amount: amountVal,
        paid_amount: net > 0 ? net.toString() : amountVal,
        period_start: periodStart,
        period_end: periodEnd,
      };
    });
    setIsResidentDropdownOpen(false);
    setResidentSearch('');
  };

  const handleAmountChange = (amountStr: string, discountStr: string) => {
    const amt = parseFloat(amountStr) || 0;
    const disc = parseFloat(discountStr) || 0;
    const net = Math.max(0, amt - disc);
    setFormData((prev) => ({
      ...prev,
      amount: amountStr,
      discount: discountStr,
      paid_amount: net.toString(),
      balance_amount: '0',
    }));
  };

  const handlePaidChange = (paidStr: string) => {
    const amt = parseFloat(formData.amount) || 0;
    const disc = parseFloat(formData.discount) || 0;
    const net = Math.max(0, amt - disc);
    const paid = parseFloat(paidStr) || 0;
    const bal = Math.max(0, net - paid);
    setFormData((prev) => ({
      ...prev,
      paid_amount: paidStr,
      balance_amount: bal.toString(),
    }));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.guest_id || !formData.amount || parseFloat(formData.amount) <= 0) {
      toastError('Please select a resident and enter a valid fee amount greater than ₹0');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        guest_id: parseInt(formData.guest_id, 10),
        date: getTodayISTISODate(),
        fee_type: formData.fee_type,
        amount: parseFloat(formData.amount),
        discount: parseFloat(formData.discount) || 0,
        paid_amount: parseFloat(formData.paid_amount) || parseFloat(formData.amount),
        balance_amount: parseFloat(formData.balance_amount) || 0,
        payment_mode: formData.payment_mode,
        payment_reference: formData.payment_reference || null,
        period_start: formData.period_start || null,
        period_end: formData.period_end || null,
        remarks: formData.remarks || null,
      };

      const newRec = await feeReceiptService.createReceipt(payload);
      invalidateReceiptPdfCache(`receipt:${newRec.id}`);
      success(`Receipt ${newRec.receipt_no} generated!`, 'Payment Recorded');
      setIsCreateOpen(false);
      await loadData();
      handleOpenExistingReceipt(newRec);
    } catch (err: any) {
      toastError(err.response?.data?.detail || 'Receipt generation failed', 'Error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openWhatsAppFallbackUrl = (guestName: string, filename: string) => {
    const rawPhone = selectedReceipt?.guest?.contact_no || selectedReceipt?.guest?.guardian_phone || '';
    const cleanPhone = rawPhone.replace(/\D/g, '');
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const messageText = encodeURIComponent(guestName);
    const waUrl = phoneWithCountry
      ? messageText
        ? `https://wa.me/${phoneWithCountry}?text=${messageText}`
        : `https://wa.me/${phoneWithCountry}`
      : messageText
      ? `https://wa.me/?text=${messageText}`
      : `https://wa.me/`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');
    success(`Receipt PDF downloaded! Please attach ${filename} in WhatsApp chat.`, 'WhatsApp PDF Ready');
  };

  const generateReceiptPdfForCurrentView = async () => {
    const printEl = document.getElementById('printable-receipt');
    if (!printEl) throw new Error('Receipt element not found');
    const recNum = receiptEditState.receiptNo || selectedReceipt?.receipt_no || 'Receipt';
    return getOrGenerateReceiptPdf({
      receiptKey: currentReceiptKey,
      signature: currentPdfSignature,
      receiptNo: recNum,
      printElement: printEl,
      scaleWrapper: previewScaleWrapperRef.current,
    });
  };

  const handleDownloadPdf = async () => {
    if (!isReceiptModalOpen) return;
    const actionKey = `${currentReceiptKey}:download`;
    if (actionInFlightRef.current === actionKey) return;

    // Fast path: download cached PDF immediately when available
    const cached = getCachedReceiptPdf(currentReceiptKey, currentPdfSignature);
    if (cached) {
      actionInFlightRef.current = actionKey;
      try {
        downloadReceiptPdfBlob(cached.blob, cached.filename);
        success(`Receipt PDF (${cached.filename}) downloaded successfully!`, 'Downloaded');
      } finally {
        window.setTimeout(() => {
          if (actionInFlightRef.current === actionKey) {
            actionInFlightRef.current = null;
          }
        }, 300);
      }
      return;
    }

    actionInFlightRef.current = actionKey;
    setLoadingActionKey(actionKey);
    try {
      const result = await generateReceiptPdfForCurrentView();
      downloadReceiptPdfBlob(result.blob, result.filename);
      success(`Receipt PDF (${result.filename}) downloaded successfully!`, 'Downloaded');
    } catch (err: any) {
      console.error('PDF download error:', err);
      toastError('Failed to generate PDF receipt. You can try Print Receipt instead.');
    } finally {
      actionInFlightRef.current = null;
      setLoadingActionKey((prev) => (prev === actionKey ? null : prev));
    }
  };

  const sharePreparedPdf = async (
    blob: Blob,
    filename: string,
    guestName: string,
    receiptKey: string,
    signature: string
  ) => {
    const pdfFile = new File([blob], filename, { type: 'application/pdf' });

    if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
      try {
        await navigator.share({
          files: [pdfFile],
          ...(guestName ? { title: guestName, text: guestName } : {}),
        });
        setPendingShareTarget(null);
        success('Receipt PDF shared successfully!', 'Shared');
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
        if (err?.name === 'NotAllowedError') {
          setPendingShareTarget({
            receiptKey,
            signature,
            guestName,
            filename,
          });
          info('Receipt PDF is ready. Tap "Tap to Share PDF" to open WhatsApp.', 'Ready to Share');
          return;
        }
        throw err;
      }
      return;
    }

    // Desktop / non-WebShare-files fallback: reuse the exact generated Blob
    downloadReceiptPdfBlob(blob, filename);
    openWhatsAppFallbackUrl(guestName, filename);
  };

  const handleShareWhatsApp = async () => {
    if (!isReceiptModalOpen) return;
    const actionKey = `${currentReceiptKey}:whatsapp`;
    if (actionInFlightRef.current === actionKey) return;

    const guestName = (
      receiptEditState.guestName ||
      selectedReceipt?.guest?.name ||
      selectedReceipt?.guest_name ||
      ''
    ).trim();

    // Fast path: check cache synchronously so navigator.share preserves direct user activation
    const cached = getCachedReceiptPdf(currentReceiptKey, currentPdfSignature);
    if (cached) {
      actionInFlightRef.current = actionKey;
      setLoadingActionKey(actionKey);
      try {
        await sharePreparedPdf(
          cached.blob,
          cached.filename,
          guestName,
          currentReceiptKey,
          currentPdfSignature
        );
      } catch (err: any) {
        console.error('WhatsApp share error:', err);
        toastError('Failed to share PDF. You can use "Download PDF" instead.');
      } finally {
        actionInFlightRef.current = null;
        setLoadingActionKey((prev) => (prev === actionKey ? null : prev));
      }
      return;
    }

    actionInFlightRef.current = actionKey;
    setLoadingActionKey(actionKey);
    try {
      const generated = await generateReceiptPdfForCurrentView();
      await sharePreparedPdf(
        generated.blob,
        generated.filename,
        guestName,
        currentReceiptKey,
        currentPdfSignature
      );
    } catch (err: any) {
      console.error('WhatsApp share error:', err);
      toastError('Failed to share PDF. You can use "Download PDF" instead.');
    } finally {
      actionInFlightRef.current = null;
      setLoadingActionKey((prev) => (prev === actionKey ? null : prev));
    }
  };

  const handleReadyShareTap = async () => {
    if (!pendingShareTarget) return;
    const cached = getCachedReceiptPdf(pendingShareTarget.receiptKey, pendingShareTarget.signature);
    if (!cached) {
      setPendingShareTarget(null);
      await handleShareWhatsApp();
      return;
    }
    const actionKey = `${pendingShareTarget.receiptKey}:whatsapp`;
    if (actionInFlightRef.current === actionKey) return;
    actionInFlightRef.current = actionKey;
    setLoadingActionKey(actionKey);
    try {
      await sharePreparedPdf(
        cached.blob,
        cached.filename,
        pendingShareTarget.guestName,
        pendingShareTarget.receiptKey,
        pendingShareTarget.signature
      );
    } catch (err: any) {
      console.error('WhatsApp ready-share error:', err);
      toastError('Failed to share PDF. You can use "Download PDF" instead.');
    } finally {
      actionInFlightRef.current = null;
      setLoadingActionKey((prev) => (prev === actionKey ? null : prev));
    }
  };

  const handlePrint = () => {
    const printEl = document.getElementById('printable-receipt');
    if (!printEl) {
      window.print();
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      window.print();
      return;
    }

    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((el) => el.outerHTML)
      .join('\n');

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>Receipt_${receiptEditState.receiptNo || selectedReceipt?.receipt_no || 'Receipt'}</title>
          ${styles}
          <style>
            @page {
              size: 182.3mm 200.4mm;
              margin: 0mm;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              width: 182.3mm !important;
              height: 200.4mm !important;
              max-height: 200.4mm !important;
              background: #ffffff !important;
              overflow: hidden !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #printable-receipt {
              width: 182.3mm !important;
              height: 200.4mm !important;
              min-height: 200.4mm !important;
              max-height: 200.4mm !important;
              margin: 0 !important;
              box-shadow: none !important;
              border: none !important;
              page-break-inside: avoid !important;
              page-break-after: avoid !important;
              break-inside: avoid !important;
              break-after: avoid !important;
            }
          </style>
        </head>
        <body>
          ${printEl.outerHTML}
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        try {
          document.body.removeChild(iframe);
        } catch (e) {}
      }, 2000);
    }, 350);
  };

  const formatDateDMY = (dateStr?: string | null): string => {
    if (!dateStr) return '';
    const parts = dateStr.split('T')[0].split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  };

  const formatRoomBed = (receipt: FeeReceipt): string => {
    const room = receipt.room_number || receipt.guest?.room_number || 'N/A';
    const bed = receipt.guest?.bed_number || 'Not Assigned';
    return `Room ${room} · Bed ${bed}`;
  };

  const formatPackage = (receipt: FeeReceipt): string => {
    return receipt.package_name || (receipt.guest as any)?.package_name || 'Standard Double Sharing';
  };

  const formatBillingPeriod = (receipt: FeeReceipt): string => {
    if (receipt.billing_period) return receipt.billing_period;
    if (receipt.period_start && receipt.period_end) {
      return `${formatDateDDMMYYYY(receipt.period_start)} to ${formatDateDDMMYYYY(receipt.period_end)}`;
    }
    if (receipt.period_start) {
      const cycle = calculateBillingPeriod(receipt.period_start);
      return `${formatDateDDMMYYYY(cycle.periodStart)} to ${formatDateDDMMYYYY(cycle.periodEnd)}`;
    }
    const cycle = calculateBillingPeriod(receipt.date);
    return `${formatDateDDMMYYYY(cycle.periodStart)} to ${formatDateDDMMYYYY(cycle.periodEnd)}`;
  };

  const columns: Column<FeeReceipt>[] = [
    {
      header: 'Receipt No',
      accessor: (item) => <span className="font-extrabold text-primary">{item.receipt_no}</span>,
    },
    {
      header: 'Date',
      accessor: (item) => (
        <div className="flex items-center gap-1 text-xs text-slate-600 font-medium">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>{item.date}</span>
        </div>
      ),
    },
    {
      header: 'Resident',
      accessor: (item) => (
        <div>
          <div className="font-bold text-navy-900">{item.guest?.name || item.guest_name || 'Resident'}</div>
          <div className="text-xs text-slate-400">
            {item.guest?.contact_no || (item.room_number ? `Room ${item.room_number}` : 'Manual Entry')}
          </div>
        </div>
      ),
    },
    {
      header: 'Fee Type',
      accessor: (item) => (
        <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
          {item.fee_type || 'Accommodation Fee'}
        </span>
      ),
    },
    {
      header: 'Paid Amount',
      accessor: (item) => (
        <div>
          <span className="text-sm font-extrabold text-emerald-700">
            ₹{(item.paid_amount ?? item.amount).toLocaleString()}
          </span>
          {item.balance_amount && item.balance_amount > 0 ? (
            <div className="text-[10px] text-rose-600 font-bold">
              Bal: ₹{item.balance_amount.toLocaleString()}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      header: 'Payment Mode',
      accessor: (item) => (
        <span className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700">
          {item.payment_mode}
        </span>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      accessor: (item) => (
        <button
          onClick={() => handleOpenExistingReceipt(item)}
          className="px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary-50 rounded-lg flex items-center gap-1 transition-colors"
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>View / Print</span>
        </button>
      ),
    },
  ];

  const selectedResidentGuest = guests.find((g) => g.id.toString() === formData.guest_id) || null;
  const filteredResidents = guests.filter((g) => {
    const q = residentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      g.name.toLowerCase().includes(q) ||
      (g.contact_no && g.contact_no.toLowerCase().includes(q)) ||
      (g.room_number && g.room_number.toLowerCase().includes(q)) ||
      (g.bed_number && g.bed_number.toLowerCase().includes(q))
    );
  });

  const handleOpenIssueModal = () => {
    const firstGuest = guests[0];
    let initialAmount = '';
    const todayStr = getTodayISTISODate();
    let initialStart = todayStr;
    let initialEnd = '';

    if (firstGuest) {
      if (firstGuest.monthly_fee && firstGuest.monthly_fee > 0) {
        initialAmount = firstGuest.monthly_fee.toString();
      } else if (firstGuest.agreed_rent && firstGuest.agreed_rent > 0) {
        initialAmount = firstGuest.agreed_rent.toString();
      }

      if (firstGuest.admission_date) {
        const cycle = getCycleForDate(firstGuest.admission_date, todayStr);
        initialStart = cycle.periodStart;
        initialEnd = cycle.periodEnd;
      } else if (firstGuest.current_period_start && firstGuest.current_period_end) {
        initialStart = firstGuest.current_period_start;
        initialEnd = firstGuest.current_period_end;
      } else {
        const cycle = calculateBillingPeriod(todayStr);
        initialStart = cycle.periodStart;
        initialEnd = cycle.periodEnd;
      }
    } else {
      const cycle = calculateBillingPeriod(todayStr);
      initialStart = cycle.periodStart;
      initialEnd = cycle.periodEnd;
    }

    setResidentSearch('');
    setIsResidentDropdownOpen(false);
    setFormData({
      guest_id: firstGuest?.id.toString() || '',
      date: todayStr,
      fee_type: 'Hostel Accommodation Fee',
      amount: initialAmount,
      discount: '0',
      paid_amount: initialAmount,
      balance_amount: '0',
      payment_mode: 'UPI',
      payment_reference: '',
      period_start: initialStart,
      period_end: initialEnd,
      remarks: '',
    });
    setIsCreateOpen(true);
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center sm:justify-end gap-2.5 sm:gap-3 w-full">
        <Button
          variant="outline"
          icon={<FileEdit className="w-4 h-4" />}
          onClick={handleOpenManualReceipt}
          className="w-full sm:w-auto border-primary text-primary hover:bg-primary-50 hover:border-primary-600 font-semibold"
        >
          Manual Receipt
        </Button>
        <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={handleOpenIssueModal}
          className="w-full sm:w-auto"
        >
          Issue Fee Receipt
        </Button>
      </div>

      {/* MOBILE CARD LIST (Android / iPhone / PWA) */}
      <div className="sm:hidden flex flex-col gap-3">
        {isLoading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-400">
            <div className="flex flex-col items-center justify-center gap-2">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Loading receipts...</span>
            </div>
          </div>
        ) : receipts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-500 text-sm font-medium">
            No fee receipts recorded yet.
          </div>
        ) : (
          receipts.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-primary block">{item.receipt_no}</span>
                  <div className="font-bold text-navy-900 text-base mt-0.5">
                    {item.guest?.name || item.guest_name || 'Resident'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {item.guest?.contact_no || (item.room_number ? `Room ${item.room_number}` : 'Manual Receipt')}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-extrabold text-emerald-700">
                    ₹{(item.paid_amount ?? item.amount).toLocaleString()}
                  </div>
                  {item.balance_amount && item.balance_amount > 0 ? (
                    <div className="text-[11px] text-rose-600 font-bold">
                      Bal: ₹{item.balance_amount.toLocaleString()}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <div className="flex items-center gap-1.5 text-slate-500 font-medium">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>{formatDateDMY(item.date)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    {item.fee_type || 'Accommodation Fee'}
                  </span>
                  <span className="font-semibold text-slate-700 bg-purple-50 text-primary px-2 py-0.5 rounded">
                    {item.payment_mode}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleOpenExistingReceipt(item)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-semibold text-primary bg-primary-50/70 hover:bg-primary-50 border border-primary/20 rounded-xl flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
              >
                <Receipt className="w-4 h-4" />
                <span>View / Print Receipt</span>
              </button>
            </div>
          ))
        )}
      </div>

      {/* DESKTOP & TABLET TABLE */}
      <div className="hidden sm:block">
        <DataTable
          columns={columns}
          data={receipts}
          keyExtractor={(item) => item.id}
          isLoading={isLoading}
          emptyMessage="No fee receipts recorded yet."
        />
      </div>

      {/* SIMPLIFIED ISSUE FEE RECEIPT MODAL (REGISTERED RESIDENTS) */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsResidentDropdownOpen(false);
          setIsCreateOpen(false);
        }}
        title="Issue Fee Receipt"
        subtitle="Records payment into accounting ledger automatically"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Searchable Resident Selection Dropdown */}
            <div className="w-full flex flex-col gap-1.5 relative" ref={residentDropdownRef}>
              <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Select Resident
              </label>
              <button
                type="button"
                onClick={() => setIsResidentDropdownOpen((prev) => !prev)}
                className="w-full rounded-xl border border-slate-200 hover:border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm min-h-[44px] sm:min-h-[40px] text-navy-900 transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent flex items-center justify-between gap-2 text-left"
              >
                <span className={`truncate ${selectedResidentGuest ? 'text-navy-900 font-medium' : 'text-slate-400'}`}>
                  {selectedResidentGuest
                    ? `${selectedResidentGuest.name} (${
                        selectedResidentGuest.room_number
                          ? `Room ${selectedResidentGuest.room_number}`
                          : selectedResidentGuest.contact_no
                      }${
                        selectedResidentGuest.monthly_fee
                          ? ` • ₹${selectedResidentGuest.monthly_fee.toLocaleString()}/mo`
                          : ''
                      })`
                    : 'Select Resident...'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                    isResidentDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isResidentDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-slate-100 bg-slate-50/70">
                    <div className="relative flex items-center">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                      <input
                        type="text"
                        value={residentSearch}
                        onChange={(e) => setResidentSearch(e.target.value)}
                        placeholder="Search by name, room, or phone..."
                        autoFocus
                        className="w-full pl-9 pr-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/25 text-navy-900 placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 touch-scroll">
                    {filteredResidents.length === 0 ? (
                      <div className="px-3.5 py-4 text-xs text-slate-400 text-center">
                        No registered residents match &ldquo;{residentSearch}&rdquo;
                      </div>
                    ) : (
                      filteredResidents.map((g) => {
                        const isSelected = g.id.toString() === formData.guest_id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => handleResidentChange(g.id.toString())}
                            className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors min-h-[44px] ${
                              isSelected ? 'bg-primary-50/80 text-primary' : 'hover:bg-slate-50 text-navy-900'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold truncate">{g.name}</div>
                              <div className="text-xs text-slate-500 truncate">
                                {formatGuestRoomBed(g) || g.contact_no}
                                {g.monthly_fee ? ` • ₹${g.monthly_fee.toLocaleString()}/mo` : ''}
                              </div>
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <Input
              label="Receipt Date (IST)"
              type="text"
              value={formatDateDDMMYYYY(formData.date)}
              readOnly
              aria-readonly="true"
              tabIndex={-1}
              className="bg-slate-100 border-slate-300 text-slate-900 font-semibold cursor-not-allowed focus:ring-0 focus:border-slate-300"
            />
          </div>

          <Input
            label="Room / Bed No."
            value={formatGuestRoomBed(selectedResidentGuest)}
            placeholder="Auto-populated from selected resident"
            readOnly
            className="bg-slate-50 text-slate-700 font-medium"
          />

          {selectedResidentGuest && (
            <div className="p-3 bg-purple-50/80 border border-purple-100 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-navy-900 block flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  Resident Rent Agreement:{' '}
                  <strong className="text-emerald-700">
                    ₹{(selectedResidentGuest.monthly_fee || selectedResidentGuest.agreed_rent || 0).toLocaleString()} / month
                  </strong>
                </span>
                <span className="text-slate-600 mt-0.5 block">
                  Billing Period:{' '}
                  <strong className="text-primary">{formatDateDDMMYYYY(formData.period_start)}</strong> to{' '}
                  <strong className="text-primary">{formatDateDDMMYYYY(formData.period_end)}</strong>
                </span>
              </div>
              {selectedResidentGuest.admission_date && (
                <div className="sm:text-right bg-white px-2.5 py-1 rounded-lg border border-purple-200/60 shadow-xs">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Check-in Date</span>
                  <span className="font-semibold text-slate-700">
                    {formatDateDDMMYYYY(selectedResidentGuest.admission_date)}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Billing Period Start"
              type="date"
              value={formData.period_start}
              onChange={(e) => setFormData({ ...formData, period_start: e.target.value })}
            />
            <Input
              label="Billing Period End"
              type="date"
              value={formData.period_end}
              onChange={(e) => setFormData({ ...formData, period_end: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Fee Type"
              value={formData.fee_type}
              onChange={(e) => setFormData({ ...formData, fee_type: e.target.value })}
              options={[
                { value: 'Hostel Accommodation Fee', label: 'Hostel Accommodation Fee' },
                { value: 'Security Deposit', label: 'Security Deposit' },
                { value: 'Mess & Food Fee', label: 'Mess & Food Fee' },
                { value: 'Electricity & Utilities', label: 'Electricity & Utilities' },
                { value: 'Maintenance & Service', label: 'Maintenance & Service' },
                { value: 'Other / Miscellaneous', label: 'Other / Miscellaneous' },
              ]}
              required
            />

            <Select
              label="Payment Mode"
              value={formData.payment_mode}
              onChange={(e) => setFormData({ ...formData, payment_mode: e.target.value })}
              options={[
                { value: 'UPI', label: 'UPI / BANK' },
                { value: 'Cash', label: 'CASH' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Fee Amount (₹)"
              type="number"
              value={formData.amount}
              onChange={(e) => handleAmountChange(e.target.value, formData.discount)}
              required
            />
            <Input
              label="Discount (₹)"
              type="number"
              value={formData.discount}
              onChange={(e) => handleAmountChange(formData.amount, e.target.value)}
            />
            <Input
              label="Paid Amount (₹)"
              type="number"
              value={formData.paid_amount}
              onChange={(e) => handlePaidChange(e.target.value)}
              required
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-100">
            <Button variant="outline" type="button" onClick={() => setIsCreateOpen(false)} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting} className="w-full sm:w-auto">
              Generate & Record
            </Button>
          </div>
        </form>
      </Modal>

      {/* VIEW / PRINT / PDF / MANUAL RECEIPT MODAL */}
      <Modal
        isOpen={isReceiptModalOpen}
        onClose={handleCloseReceiptModal}
        title="Official Proof of Payment"
        subtitle={receiptEditState.receiptNo || selectedReceipt?.receipt_no}
        maxWidth="3xl"
      >
        {isReceiptModalOpen && (() => {
          const isReceiptSaved = !isManualDraft && selectedReceipt !== null;
          const isFormEditable = isManualDraft || isEditingReceipt;
          const isUpiOrBank =
            receiptEditState.paymentMode.toUpperCase().includes('UPI') ||
            receiptEditState.paymentMode.toUpperCase().includes('BANK') ||
            receiptEditState.paymentMode.toUpperCase().includes('ONLINE') ||
            receiptEditState.paymentMode.toUpperCase().includes('CARD');
          const isCash =
            !isUpiOrBank &&
            (receiptEditState.paymentMode.toUpperCase().includes('CASH') || !receiptEditState.paymentMode);

          return (
            <div className="flex flex-col gap-4">
              {/* RECEIPT LIVE EDITOR (PERMANENTLY VISIBLE) */}
              <div className="bg-slate-50/60 border border-slate-200 rounded-xl overflow-hidden shadow-xs p-3 sm:p-4 text-xs">
                {isReceiptSaved && canEditSavedReceipt && !isEditingReceipt && (
                  <div className="flex justify-end mb-2.5">
                    <button
                      type="button"
                      onClick={handleStartEditReceipt}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[32px] text-[11px] font-bold text-primary bg-white border border-primary/30 hover:bg-primary-50 rounded-lg transition-colors shadow-2xs cursor-pointer"
                      title="Edit receipt details"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {/* Red Field: Guest Name */}
                      <div>
                        <label className="block text-[11px] font-bold text-rose-600 uppercase mb-1">
                          Resident Name (Red Field)
                        </label>
                        <input
                          type="text"
                          value={receiptEditState.guestName}
                          readOnly={!isFormEditable}
                          aria-readonly={!isFormEditable}
                          onChange={(e) =>
                            isFormEditable &&
                            setReceiptEditState((prev) => ({ ...prev, guestName: e.target.value }))
                          }
                          className={`w-full px-3 py-2 sm:px-2.5 sm:py-1.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 rounded-lg font-bold text-slate-900 opacity-100 ${
                            isFormEditable
                              ? 'bg-white border border-rose-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20'
                              : 'bg-slate-100 border border-slate-300 cursor-default focus:outline-none'
                          }`}
                          placeholder="e.g. MOHAMMED SHIBIL"
                        />
                      </div>

                      {/* Red Field: Room No */}
                      <div>
                        <label className="block text-[11px] font-bold text-rose-600 uppercase mb-1">
                          Room / Bed No (Red Field)
                        </label>
                        <input
                          type="text"
                          value={receiptEditState.roomNo}
                          readOnly={!isFormEditable}
                          aria-readonly={!isFormEditable}
                          onChange={(e) =>
                            isFormEditable &&
                            setReceiptEditState((prev) => ({ ...prev, roomNo: e.target.value }))
                          }
                          className={`w-full px-3 py-2 sm:px-2.5 sm:py-1.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 rounded-lg font-bold text-slate-900 opacity-100 ${
                            isFormEditable
                              ? 'bg-white border border-rose-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20'
                              : 'bg-slate-100 border border-slate-300 cursor-default focus:outline-none'
                          }`}
                          placeholder="e.g. 101 or 101 - BED A"
                        />
                      </div>

                      {/* Red Field: Description */}
                      <div>
                        <label className="block text-[11px] font-bold text-rose-600 uppercase mb-1">
                          Description (Red Field)
                        </label>
                        <input
                          type="text"
                          value={receiptEditState.description}
                          readOnly={!isFormEditable}
                          aria-readonly={!isFormEditable}
                          onChange={(e) =>
                            isFormEditable &&
                            setReceiptEditState((prev) => ({ ...prev, description: e.target.value }))
                          }
                          className={`w-full px-3 py-2 sm:px-2.5 sm:py-1.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 rounded-lg font-bold text-slate-900 opacity-100 ${
                            isFormEditable
                              ? 'bg-white border border-rose-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20'
                              : 'bg-slate-100 border border-slate-300 cursor-default focus:outline-none'
                          }`}
                          placeholder="e.g. December Month Rent"
                        />
                      </div>

                      {/* Red Field: Amount */}
                      <div>
                        <label className="block text-[11px] font-bold text-rose-600 uppercase mb-1">
                          Amount Collected (₹) (Red Field)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={receiptEditState.amount}
                          readOnly={!isFormEditable}
                          aria-readonly={!isFormEditable}
                          onChange={(e) =>
                            isFormEditable &&
                            setReceiptEditState((prev) => ({ ...prev, amount: e.target.value }))
                          }
                          className={`w-full px-3 py-2 sm:px-2.5 sm:py-1.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 rounded-lg font-bold text-slate-900 opacity-100 ${
                            isFormEditable
                              ? 'bg-white border border-rose-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20'
                              : 'bg-slate-100 border border-slate-300 cursor-default focus:outline-none'
                          }`}
                          placeholder="e.g. 5,500"
                        />
                      </div>

                      {/* Receipt No (Permanently Read-Only) */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                          Receipt No
                        </label>
                        <input
                          type="text"
                          value={receiptEditState.receiptNo}
                          readOnly
                          aria-readonly="true"
                          tabIndex={-1}
                          className="w-full px-3 py-2 sm:px-2.5 sm:py-1.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 bg-slate-100 border border-slate-300 rounded-lg font-semibold text-slate-900 opacity-100 cursor-not-allowed focus:outline-none"
                        />
                      </div>

                      {/* Receipt Date (Permanently Read-Only, IST) */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                          Receipt Date
                        </label>
                        <input
                          type="text"
                          value={receiptEditState.receiptDate}
                          readOnly
                          aria-readonly="true"
                          tabIndex={-1}
                          className="w-full px-3 py-2 sm:px-2.5 sm:py-1.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 bg-slate-100 border border-slate-300 rounded-lg font-semibold text-slate-900 opacity-100 cursor-not-allowed focus:outline-none"
                          placeholder="DD/MM/YYYY"
                        />
                      </div>

                      {/* Transaction Date */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                          Transaction Date
                        </label>
                        <input
                          type="text"
                          value={receiptEditState.transactionDate}
                          readOnly={!isFormEditable}
                          aria-readonly={!isFormEditable}
                          onChange={(e) =>
                            isFormEditable &&
                            setReceiptEditState((prev) => ({
                              ...prev,
                              transactionDate: e.target.value,
                            }))
                          }
                          className={`w-full px-3 py-2 sm:px-2.5 sm:py-1.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 rounded-lg font-medium text-slate-900 opacity-100 ${
                            isFormEditable
                              ? 'bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary/20'
                              : 'bg-slate-100 border border-slate-300 cursor-default focus:outline-none'
                          }`}
                          placeholder="DD/MM/YYYY"
                        />
                      </div>

                      {/* Mode of Payment */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                          Mode of Payment
                        </label>
                        <select
                          value={receiptEditState.paymentMode}
                          disabled={!isFormEditable}
                          aria-disabled={!isFormEditable}
                          onChange={(e) =>
                            isFormEditable &&
                            setReceiptEditState((prev) => ({ ...prev, paymentMode: e.target.value }))
                          }
                          style={
                            !isFormEditable
                              ? { WebkitTextFillColor: '#0f172a', opacity: 1 }
                              : undefined
                          }
                          className={`w-full px-3 py-2 sm:px-2.5 sm:py-1.5 text-base sm:text-xs min-h-[42px] sm:min-h-0 rounded-lg font-medium text-slate-900 opacity-100 ${
                            isFormEditable
                              ? 'bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary/20'
                              : 'bg-slate-100 border border-slate-300 cursor-not-allowed appearance-none focus:outline-none'
                          }`}
                        >
                          <option value="UPI">UPI / BANK</option>
                          <option value="Cash">CASH</option>
                        </select>
                      </div>

                      {/* Action Buttons (Visible only while creating manual receipt or editing saved receipt) */}
                      {isFormEditable && (
                        <div className="sm:col-span-2 md:col-span-1 flex items-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleSaveReceiptEdits}
                            disabled={isSavingReceipt}
                            className="flex-1 min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-bold text-white bg-primary hover:bg-primary-600 disabled:opacity-60 rounded-lg flex items-center justify-center gap-1 transition-colors shadow-xs"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{isSavingReceipt ? 'Saving...' : 'Save Changes'}</span>
                          </button>
                          {isEditingReceipt ? (
                            <button
                              type="button"
                              onClick={handleCancelReceiptEdit}
                              disabled={isSavingReceipt}
                              className="min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-60 rounded-lg flex items-center justify-center gap-1 transition-colors"
                              title="Cancel editing and restore saved values"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleResetReceiptEdits}
                              className="min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg flex items-center justify-center gap-1 transition-colors"
                              title="Clear fields"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      )}
                </div>
              </div>

              {/* Responsive Visual Preview Container (PDF layout inside #printable-receipt stays strictly fixed 688x758) */}
              <div
                ref={previewContainerRef}
                className="w-full overflow-x-auto bg-slate-100/70 p-2 sm:p-6 rounded-xl border border-slate-200/80"
              >
                <div
                  style={{
                    width: `${Math.round(688 * previewScale)}px`,
                    height: `${Math.round(758 * previewScale)}px`,
                    margin: '0 auto',
                  }}
                >
                  {/* Visual card wrapper for screen preview matching exact 516.64pt x 568.11pt proportions (ratio 0.909) */}
                  <div
                    ref={previewScaleWrapperRef}
                    className="bg-white border border-slate-300 shadow-xl overflow-hidden origin-top-left"
                    style={{
                      width: '688px',
                      height: '758px',
                      transform: previewScale < 1 ? `scale(${previewScale})` : 'none',
                    }}
                  >
                    {/* Master Reference Receipt Canvas: 516.64pt x 568.11pt (688px x 758px at 96 DPI) */}
                    <div
                      id="printable-receipt"
                      ref={receiptPrintRef}
                      className="bg-white text-[#333333] text-left select-text flex flex-col"
                      style={{
                        width: '688px',
                        minWidth: '688px',
                        maxWidth: '688px',
                        height: '758px',
                        minHeight: '758px',
                        maxHeight: '758px',
                        boxSizing: 'border-box',
                        backgroundColor: '#ffffff',
                        fontFamily: "'Montserrat', sans-serif",
                        overflow: 'hidden',
                        position: 'relative',
                      }}
                    >
                    {/* Top & Main Content Container with Exact CorelDRAW Spacing */}
                    <div style={{ padding: '42px 56px 0px 56px' }}>
                      {/* 1. TOP HEADER */}
                      <div className="flex justify-between items-start gap-4">
                        {/* Left: Official Logo & ISO Certification Badge (exact uploaded asset) */}
                        <div
                          style={{
                            width: '160px',
                            height: '73px',
                            position: 'relative',
                            overflow: 'hidden',
                            flexShrink: 0,
                          }}
                        >
                          <img
                            src={embeddedLogoSrc || zellaReceiptLogo}
                            alt="Zella Ladies Hostel"
                            style={{
                              position: 'absolute',
                              left: '-53.5px',
                              top: '-40.2px',
                              width: '318px',
                              maxWidth: 'none',
                              height: 'auto',
                              display: 'block',
                              pointerEvents: 'none',
                            }}
                          />
                        </div>

                        {/* Right: Contact Information */}
                        <div className="flex flex-col items-start gap-1 text-[11.5px] text-[#000000]">
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-[#3A375E] shrink-0" />
                            <span className="font-medium text-[#000000]">Opp. Bharat Petroleum, Kottakkal</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Mail className="w-3.5 h-3.5 text-[#3A375E] shrink-0" />
                            <span className="font-medium text-[#000000]">zellahostel@gmail.com</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Phone className="w-3.5 h-3.5 text-[#3A375E] shrink-0" />
                            <span className="font-bold text-[#000000]">9645 7000 27 | 9645 7000 28</span>
                          </div>
                        </div>
                      </div>

                      {/* 2. TITLE & RECEIVED FROM METADATA */}
                      <div className="flex justify-between items-start gap-4" style={{ marginTop: '28px' }}>
                        {/* Left: RECEIVED FROM & Red-highlighted Dynamic Fields */}
                        <div>
                          <div className="text-[10.5px] font-bold text-[#333333] tracking-wider uppercase mb-1">
                            RECEIVED FROM
                          </div>
                          <div
                            className="text-[15px] font-extrabold uppercase tracking-wide leading-tight"
                            style={{ color: receiptEditState.redAccent ? '#E31E24' : '#333333' }}
                          >
                            {receiptEditState.guestName || '\u00A0'}
                          </div>
                          <div
                            className="text-[12.5px] font-bold uppercase tracking-wide mt-1"
                            style={{ color: receiptEditState.redAccent ? '#E31E24' : '#333333' }}
                          >
                            {formatRoomNoWithPrefix(receiptEditState.roomNo) || '\u00A0'}
                          </div>
                        </div>

                        {/* Right: Proof of Payment & Receipt Details */}
                        <div className="text-right shrink-0">
                          <div className="text-[18px] font-semibold text-[#333333] tracking-normal leading-tight mb-2">
                            Proof of Payment
                          </div>
                          <div className="text-[12.5px] font-semibold">
                            <span className="font-normal text-[#999999]">No. : </span>
                            <span className="font-bold text-[#1a1a1a]">{receiptEditState.receiptNo}</span>
                          </div>
                          <div className="text-[12.5px] font-semibold mt-0.5">
                            <span className="font-normal text-[#999999]">Date : </span>
                            <span className="font-bold text-[#1a1a1a]">{receiptEditState.receiptDate}</span>
                          </div>
                        </div>
                      </div>

                      {/* 3. MAIN PAYMENT TABLE (DESCRIPTION | AMOUNT) */}
                      <table style={{ width: '100%', borderCollapse: 'collapse', borderTop: '0.75px solid #000000', borderBottom: '0.75px solid #000000', marginTop: '20px' }}>
                        <thead>
                          <tr style={{ borderBottom: '0.75px solid #000000', height: '24px' }}>
                            <th style={{ padding: '4px 10px', textAlign: 'left', borderRight: '0.75px solid #000000', width: '76.7%', fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#333333' }}>
                              DESCRIPTION
                            </th>
                            <th style={{ padding: '4px 10px', textAlign: 'right', width: '23.3%', fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#333333' }}>
                              AMOUNT
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr style={{ height: '46px' }}>
                            <td style={{ padding: '9px 10px', textAlign: 'left', borderRight: '0.75px solid #000000', verticalAlign: 'middle' }}>
                              <span
                                className="text-[14px] font-bold"
                                style={{ color: receiptEditState.redAccent ? '#E31E24' : '#333333' }}
                              >
                                {receiptEditState.description || '\u00A0'}
                              </span>
                            </td>
                            <td style={{ padding: '9px 10px', textAlign: 'right', verticalAlign: 'middle' }}>
                              <span
                                className="text-[14px] font-bold"
                                style={{ color: receiptEditState.redAccent ? '#E31E24' : '#333333' }}
                              >
                                {receiptEditState.amount ? `₹${receiptEditState.amount}` : '₹'}
                              </span>
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      {/* 4. MODE OF PAYMENT & TRANSACTION DATE */}
                      <div className="flex flex-wrap justify-between items-center gap-2 text-[11.5px]" style={{ marginTop: '16px' }}>
                        <div className="flex items-center gap-4">
                          <span className="font-extrabold text-[#333333] tracking-wider uppercase">
                            MODE OF PAYMENT
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#333333]">
                            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '12px', height: '12px', border: '1.2px solid #333333', verticalAlign: 'middle', backgroundColor: '#ffffff' }}>
                              {isUpiOrBank && (
                                <svg className="w-2.5 h-2.5 text-[#333333]" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polyline points="2 6 4.5 9 10 3" />
                                </svg>
                              )}
                            </span>
                            <span>UPI / BANK</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#333333] ml-2">
                            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '12px', height: '12px', border: '1.2px solid #333333', verticalAlign: 'middle', backgroundColor: '#ffffff' }}>
                              {isCash && (
                                <svg className="w-2.5 h-2.5 text-[#333333]" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polyline points="2 6 4.5 9 10 3" />
                                </svg>
                              )}
                            </span>
                            <span>CASH</span>
                          </span>
                        </div>
                        <div className="font-extrabold text-[#333333] tracking-wider uppercase">
                          TRANSACTION DATE &nbsp; <span className="font-semibold text-[#000000]">{receiptEditState.transactionDate}</span>
                        </div>
                      </div>

                      {/* Computer-generated payment notice matching reference */}
                      <div className="text-[9.5px] text-[#666666] font-medium text-right mt-1">
                        **This is computer generated payment proof, no signature required
                      </div>
                      {/* Divider line 1 under payment notice matching CorelDRAW 40% black */}
                      <div style={{ borderBottom: '0.75px solid #999999', marginTop: '12px', marginBottom: '10px' }} />

                      {/* 5. REFUND POLICY */}
                      <div>
                        <div
                          className="text-[11.5px] font-extrabold tracking-wider uppercase mb-1"
                          style={{ color: '#E31E24' }}
                        >
                          {receiptEditState.refundPolicyTitle}
                        </div>
                        <p className="text-[10px] text-[#666666] leading-[1.38] font-normal" style={{ maxWidth: '620px' }}>
                          Refund Policies and Accommodation Charges are Determined Based on the Fee Structure Outlined within Specific Packages. We Ensure Transparency in all terms and Conditions. No Refunds will be issued for Stays of 20 days or more!
                        </p>
                      </div>

                      {/* Divider line 2 under refund policy matching CorelDRAW 40% black */}
                      <div style={{ borderBottom: '0.75px solid #999999', marginTop: '8px', marginBottom: '10px' }} />

                      {/* 6. FEE STRUCTURE SECTION */}
                      <div>
                        <div
                          className="text-[11.5px] font-extrabold tracking-wider uppercase mb-1.5"
                          style={{ color: '#E31E24' }}
                        >
                          {receiptEditState.feeStructureTitle}
                        </div>

                        <div className="flex flex-row justify-between items-start gap-4">
                          {/* Left: Fee Structure Rates Table */}
                          <table style={{ width: '260px', borderCollapse: 'collapse', fontSize: '9.5px', textAlign: 'left', borderTop: '0.75px solid #000000', borderBottom: '0.75px solid #000000' }}>
                            <thead>
                              <tr style={{ borderBottom: '0.75px solid #000000', height: '21px', color: '#333333' }}>
                                <th style={{ padding: '2px 8px', borderRight: '0.75px solid #000000', width: '51%', fontWeight: '800' }}>DURATION</th>
                                <th style={{ padding: '2px 8px', width: '49%', fontWeight: '800', textAlign: 'left' }}>PRICE</th>
                              </tr>
                            </thead>
                            <tbody style={{ color: '#333333' }}>
                              <tr style={{ height: '21px' }}>
                                <td style={{ padding: '2px 8px', borderRight: '0.75px solid #000000', fontWeight: '500' }}>1 DAY</td>
                                <td style={{ padding: '2px 8px', fontWeight: '700', textAlign: 'left' }}>₹ 500/-</td>
                              </tr>
                              <tr style={{ height: '21px' }}>
                                <td style={{ padding: '2px 8px', borderRight: '0.75px solid #000000', fontWeight: '500' }}>2 TO 5 DAYS</td>
                                <td style={{ padding: '2px 8px', fontWeight: '700', textAlign: 'left' }}>₹ 350/- Per Day</td>
                              </tr>
                              <tr style={{ height: '21px' }}>
                                <td style={{ padding: '2px 8px', borderRight: '0.75px solid #000000', fontWeight: '500' }}>5 TO 10 DAYS</td>
                                <td style={{ padding: '2px 8px', fontWeight: '700', textAlign: 'left' }}>₹ 2500/-</td>
                              </tr>
                              <tr style={{ height: '21px' }}>
                                <td style={{ padding: '2px 8px', borderRight: '0.75px solid #000000', fontWeight: '500' }}>10 TO 15 DAYS</td>
                                <td style={{ padding: '2px 8px', fontWeight: '700', textAlign: 'left' }}>₹ 3500/-</td>
                              </tr>
                              <tr style={{ height: '21px' }}>
                                <td style={{ padding: '2px 8px', borderRight: '0.75px solid #000000', fontWeight: '500' }}>15 TO 20 DAYS</td>
                                <td style={{ padding: '2px 8px', fontWeight: '700', textAlign: 'left' }}>₹ 4500/-</td>
                              </tr>
                            </tbody>
                          </table>

                          {/* Right: Optional Official Seal & Signature (when toggled on by admin) */}
                          {receiptEditState.showSealAndSignature && (
                            <div className="w-[45%] flex items-end justify-between pt-1 self-stretch">
                              <div className="flex flex-col items-center">
                                <ZellaHostelSeal className="w-14 h-14" />
                              </div>
                              <div className="text-right">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-[#3A375E]">
                                  AUTHORIZED SIGNATORY
                                </div>
                                <div className="text-[9px] font-semibold text-[#666666] mt-0.5">
                                  Zella Ladies Hostel Administration
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Package Types & Food inclusion notice matching reference */}
                        <div style={{ marginTop: '10px' }}>
                          <div className="text-[11.5px] font-extrabold text-[#3A375E] uppercase tracking-wide leading-tight">
                            WE OFFER 20 TO 30 DAY PACKAGES IN TWO TYPES
                          </div>
                          <div className="text-[11px] font-bold text-[#000000] mt-0.5 leading-tight">
                            ₹ 5000/- (Upper Bed) &nbsp; | &nbsp; ₹ 5500/- (Bottom Bed)
                          </div>
                          <div className="text-[11.5px] font-extrabold text-[#E5097F] uppercase tracking-wide mt-0.5 leading-tight">
                            ALL PACKAGES INCLUDE FOUR TIMES FOOD A DAY
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 7. EXACT TWO-TIER FOOTER: PINK STRIP + NAVY BOTTOM FOOTER PINNED TO BOTTOM */}
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        width: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        margin: 0,
                        padding: 0,
                      }}
                    >
                      {/* Top Pink Horizontal Strip (CorelDRAW 4.95pt -> 6.6px) */}
                      <div
                        style={{
                          width: '100%',
                          height: '6.6px',
                          backgroundColor: '#E5097F',
                        }}
                      />
                      {/* Navy Bottom Footer (CorelDRAW 26.27pt -> 35px) */}
                      <div
                        style={{
                          width: '100%',
                          height: '35px',
                          backgroundColor: '#3A375E',
                        }}
                      />
                    </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Modal Actions */}
              {(() => {
                const downloadActionKey = `${currentReceiptKey}:download`;
                const whatsappActionKey = `${currentReceiptKey}:whatsapp`;
                const isDownloadingThis = loadingActionKey === downloadActionKey;
                const isSharingThis = loadingActionKey === whatsappActionKey;
                const isReadyToShare =
                  pendingShareTarget !== null &&
                  pendingShareTarget.receiptKey === currentReceiptKey &&
                  pendingShareTarget.signature === currentPdfSignature;

                return (
                  <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 pt-2">
                    <button
                      type="button"
                      onClick={isReadyToShare ? handleReadyShareTap : handleShareWhatsApp}
                      disabled={isSharingThis}
                      className="min-h-[44px] sm:min-h-[42px] px-4 py-2 text-sm font-bold text-white bg-[#25D366] hover:bg-[#20ba59] active:bg-[#1da850] rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm shadow-[#25D366]/20 disabled:opacity-50 active:scale-[0.98]"
                    >
                      {isSharingThis ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <WhatsAppSvg className="w-4 h-4" />
                      )}
                      <span>
                        {isSharingThis
                          ? 'Preparing PDF...'
                          : isReadyToShare
                          ? 'Tap to Share PDF'
                          : 'Share PDF on WhatsApp'}
                      </span>
                    </button>

                    <Button
                      variant="outline"
                      icon={
                        isDownloadingThis ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )
                      }
                      onClick={handleDownloadPdf}
                      disabled={isDownloadingThis}
                      className="w-full sm:w-auto"
                    >
                      {isDownloadingThis ? 'Generating PDF...' : 'Download PDF'}
                    </Button>
                  </div>
                );
              })()}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
