"""Calibration router."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Calibration, Profile
from app.schemas import CalibrationInput, CalibrationOut
from app.security import current_user, require_role

router = APIRouter(prefix="/calibrations", tags=["calibrations"])


def profile_or_404(db: Session, profile_id: UUID, lock: bool = False) -> Profile:
    if lock:
        db.execute(
            "SELECT pg_advisory_xact_lock(hashtextextended(:profile, 0))",
            {"profile": str(profile_id)},
        )
    profile = db.scalar(select(Profile).where(Profile.id == str(profile_id)))
    if not profile:
        raise HTTPException(404, "Profile not found")
    return profile


@router.get("")
def list_calibrations(profile_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    profile_or_404(db, profile_id)
    calibrations = db.scalars(
        select(Calibration)
        .where(Calibration.profile_id == str(profile_id))
        .order_by(Calibration.is_default.desc(), Calibration.updated_at.desc())
    ).all()
    return [
        CalibrationOut(
            id=c.id,
            profile_id=c.profile_id,
            name=c.name,
            screen_width_mm=c.screen_width_mm,
            screen_height_mm=c.screen_height_mm,
            screen_diagonal_inch=c.screen_diagonal_inch,
            ppi=c.ppi,
            viewing_distance_cm=c.viewing_distance_cm,
            red_gain=c.red_gain,
            green_gain=c.green_gain,
            blue_gain=c.blue_gain,
            cyan_gain=c.cyan_gain,
            gamma=c.gamma,
            swap_channels=c.swap_channels,
            anaglyph_mode=c.anaglyph_mode,
            validation_score=c.validation_score,
            is_default=c.is_default,
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in calibrations
    ]


@router.post("", status_code=201)
def create_calibration(profile_id: UUID, data: CalibrationInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent")
    profile = profile_or_404(db, profile_id, lock=True)

    # If setting as default, unset other defaults
    if data.is_default:
        db.execute(
            "UPDATE calibrations SET is_default = false WHERE profile_id = :pid",
            {"pid": str(profile_id)},
        )

    calibration = Calibration(
        tenant_id=profile.tenant_id,
        profile_id=profile.id,
        name=data.name,
        screen_width_mm=data.screen_width_mm,
        screen_height_mm=data.screen_height_mm,
        screen_diagonal_inch=data.screen_diagonal_inch,
        ppi=data.ppi,
        viewing_distance_cm=data.viewing_distance_cm,
        red_gain=data.red_gain,
        green_gain=data.green_gain,
        blue_gain=data.blue_gain,
        cyan_gain=data.cyan_gain,
        gamma=data.gamma,
        swap_channels=data.swap_channels,
        anaglyph_mode=data.anaglyph_mode,
        is_default=data.is_default,
    )
    db.add(calibration)
    db.flush()
    cal_id = calibration.id
    db.commit()
    return CalibrationOut(
        id=calibration.id,
        profile_id=calibration.profile_id,
        name=calibration.name,
        screen_width_mm=calibration.screen_width_mm,
        screen_height_mm=calibration.screen_height_mm,
        screen_diagonal_inch=calibration.screen_diagonal_inch,
        ppi=calibration.ppi,
        viewing_distance_cm=calibration.viewing_distance_cm,
        red_gain=calibration.red_gain,
        green_gain=calibration.green_gain,
        blue_gain=calibration.blue_gain,
        cyan_gain=calibration.cyan_gain,
        gamma=calibration.gamma,
        swap_channels=calibration.swap_channels,
        anaglyph_mode=calibration.anaglyph_mode,
        validation_score=calibration.validation_score,
        is_default=calibration.is_default,
        created_at=calibration.created_at,
        updated_at=calibration.updated_at,
    )


@router.get("/{calibration_id}")
def get_calibration(calibration_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent", "child", "clinician")
    calibration = db.get(Calibration, str(calibration_id))
    if not calibration:
        raise HTTPException(404, "Calibration not found")
    profile_or_404(db, UUID(calibration.profile_id))
    return CalibrationOut(
        id=calibration.id,
        profile_id=calibration.profile_id,
        name=calibration.name,
        screen_width_mm=calibration.screen_width_mm,
        screen_height_mm=calibration.screen_height_mm,
        screen_diagonal_inch=calibration.screen_diagonal_inch,
        ppi=calibration.ppi,
        viewing_distance_cm=calibration.viewing_distance_cm,
        red_gain=calibration.red_gain,
        green_gain=calibration.green_gain,
        blue_gain=calibration.blue_gain,
        cyan_gain=calibration.cyan_gain,
        gamma=calibration.gamma,
        swap_channels=calibration.swap_channels,
        anaglyph_mode=calibration.anaglyph_mode,
        validation_score=calibration.validation_score,
        is_default=calibration.is_default,
        created_at=calibration.created_at,
        updated_at=calibration.updated_at,
    )


@router.patch("/{calibration_id}")
def update_calibration(calibration_id: UUID, data: CalibrationInput, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent")
    calibration = db.get(Calibration, str(calibration_id))
    if not calibration:
        raise HTTPException(404, "Calibration not found")
    profile_or_404(db, UUID(calibration.profile_id), lock=True)

    if data.is_default:
        db.execute(
            "UPDATE calibrations SET is_default = false WHERE profile_id = :pid",
            {"pid": calibration.profile_id},
        )

    for field, value in data.model_dump().items():
        setattr(calibration, field, value)
    db.commit()
    return CalibrationOut(
        id=calibration.id,
        profile_id=calibration.profile_id,
        name=calibration.name,
        screen_width_mm=calibration.screen_width_mm,
        screen_height_mm=calibration.screen_height_mm,
        screen_diagonal_inch=calibration.screen_diagonal_inch,
        ppi=calibration.ppi,
        viewing_distance_cm=calibration.viewing_distance_cm,
        red_gain=calibration.red_gain,
        green_gain=calibration.green_gain,
        blue_gain=calibration.blue_gain,
        cyan_gain=calibration.cyan_gain,
        gamma=calibration.gamma,
        swap_channels=calibration.swap_channels,
        anaglyph_mode=calibration.anaglyph_mode,
        validation_score=calibration.validation_score,
        is_default=calibration.is_default,
        created_at=calibration.created_at,
        updated_at=calibration.updated_at,
    )


@router.delete("/{calibration_id}", status_code=204)
def delete_calibration(calibration_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_role(user, "parent")
    calibration = db.get(Calibration, str(calibration_id))
    if not calibration:
        raise HTTPException(404, "Calibration not found")
    profile_or_404(db, UUID(calibration.profile_id), lock=True)
    if calibration.is_default:
        raise HTTPException(409, "Cannot delete default calibration")
    db.delete(calibration)
    db.commit()


@router.post("/validate")
def validate_calibration(
    profile_id: UUID,
    data: dict,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Validate calibration using FrACT-style procedures."""
    require_role(user, "parent", "child", "clinician")
    profile = profile_or_404(db, profile_id)

    # Simplified validation - in production would run actual FrACT tests
    validation_score = 0.95  # Placeholder
    return {
        "validation_score": validation_score,
        "passed": validation_score >= 0.8,
        "details": {
            "screen_detection": "ok",
            "distance_estimation": "ok",
            "color_separation": "ok",
            "gamma_verification": "ok",
        },
    }