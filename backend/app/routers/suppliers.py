from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Supplier
from ..schemas import SupplierOut

router = APIRouter(prefix="/api/suppliers", tags=["Suppliers"])


@router.get("", response_model=list[SupplierOut])
def list_suppliers(db: Session = Depends(get_db)) -> list[SupplierOut]:
    suppliers = db.query(Supplier).order_by(Supplier.name.asc()).all()
    return [SupplierOut.model_validate(s) for s in suppliers]
