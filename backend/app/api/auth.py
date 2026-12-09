import secrets
from datetime import timedelta
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.core.config import settings
from app.core.security import verify_password, get_password_hash, create_access_token
from app.models.user import User, UserRole
from app.schemas.auth import (
    LoginRequest,
    Token,
    UserResponse,
    UserCreate,
    UserUpdate,
    PasswordChangeRequest,
    DeveloperAccessRequest,
)
from app.api.deps import get_current_user, require_admin

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=Token)
def login(login_data: LoginRequest, db: Session = Depends(get_db)):
    clean_username = login_data.username.strip().lower()
    # Match case-insensitively by username; allow email fallback only while username is unassigned during rollout
    user = db.query(User).filter(
        (func.lower(User.username) == clean_username)
        | ((User.username.is_(None)) & (func.lower(User.email) == clean_username))
    ).first()
    if not user or not (
        verify_password(login_data.password, user.hashed_password)
        or verify_password(login_data.password.strip(), user.hashed_password)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive"
        )

    subject = user.username or user.email
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        subject=subject,
        expires_delta=access_token_expires
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role,
        "user_name": user.full_name,
        "username": user.username or "",
        "email": user.email,
    }


@router.post("/token", response_model=Token)
def login_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    clean_username = (form_data.username or "").strip().lower()
    user = db.query(User).filter(
        (func.lower(User.username) == clean_username)
        | ((User.username.is_(None)) & (func.lower(User.email) == clean_username))
    ).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive"
        )
    subject = user.username or user.email
    access_token = create_access_token(subject=subject)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role,
        "user_name": user.full_name,
        "username": user.username or "",
        "email": user.email,
    }


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/change-password")
def change_password(
    data: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not verify_password(data.old_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password does not match"
        )
    current_user.hashed_password = get_password_hash(data.new_password)
    db.commit()
    return {"message": "Password updated successfully"}


@router.post("/verify-developer")
def verify_developer_access(
    data: DeveloperAccessRequest,
    current_user: User = Depends(get_current_user)
):
    if not secrets.compare_digest(data.password.strip(), settings.DEVELOPER_PASSWORD):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Incorrect developer password"
        )
    return {"unlocked": True, "message": "Developer access granted"}


@router.get("/users", response_model=List[UserResponse])
def list_users(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    return db.query(User).all()


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    user_in: UserCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    clean_username = user_in.username.strip().lower()
    clean_email = user_in.email.strip().lower() if user_in.email else None

    existing_username = db.query(User).filter(func.lower(User.username) == clean_username).first()
    if existing_username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already exists"
        )

    if clean_email:
        existing_email = db.query(User).filter(func.lower(User.email) == clean_email).first()
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="User with this email already exists"
            )

    user = User(
        username=clean_username,
        email=clean_email,
        full_name=user_in.full_name.strip(),
        hashed_password=get_password_hash(user_in.password),
        role=user_in.role,
        is_active=user_in.is_active,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.put("/users/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    user_in: UserUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    fields_set = user_in.model_fields_set

    if "username" in fields_set and user_in.username is not None:
        clean_username = user_in.username.strip().lower()
        dup_username = db.query(User).filter(
            func.lower(User.username) == clean_username,
            User.id != user_id
        ).first()
        if dup_username:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username already exists"
            )
        user.username = clean_username

    if "email" in fields_set:
        clean_email = user_in.email.strip().lower() if user_in.email else None
        if clean_email:
            dup_email = db.query(User).filter(
                func.lower(User.email) == clean_email,
                User.id != user_id
            ).first()
            if dup_email:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="User with this email already exists"
                )
        user.email = clean_email

    if "full_name" in fields_set and user_in.full_name is not None:
        clean_name = user_in.full_name.strip()
        if not clean_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Full name cannot be empty"
            )
        user.full_name = clean_name

    if "role" in fields_set and user_in.role is not None:
        if user.id == admin.id and user_in.role != UserRole.ADMIN.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Administrators cannot remove their own ADMIN role"
            )
        user.role = user_in.role

    if "is_active" in fields_set and user_in.is_active is not None:
        if user.id == admin.id and not user_in.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Administrators cannot deactivate their own account"
            )
        user.is_active = user_in.is_active

    if user_in.password is not None and user_in.password.strip():
        user.hashed_password = get_password_hash(user_in.password)

    db.commit()
    db.refresh(user)
    return user
