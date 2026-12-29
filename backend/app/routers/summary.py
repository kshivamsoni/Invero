from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import InventoryComponent, PurchaseOrder
from ..schemas import InventorySummaryOut
from ..services import build_inventory_summary

router = APIRouter(prefix="/api/summary", tags=["Summary"])


@router.get("", response_model=InventorySummaryOut)
def get_inventory_summary(db: Session = Depends(get_db)) -> InventorySummaryOut:
    components = (
        db.query(InventoryComponent)
        .options(
            joinedload(InventoryComponent.supplier),
            joinedload(InventoryComponent.consumption_records),
            joinedload(InventoryComponent.purchase_orders).joinedload(PurchaseOrder.supplier),
        )
        .order_by(InventoryComponent.id.asc())
        .all()
    )
    purchase_orders = db.query(PurchaseOrder).all()
    return build_inventory_summary(components, purchase_orders)
