from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import PurchaseOrder
from ..schemas import PurchaseOrderOut, PurchaseOrderStatus
from ..services import find_component_by_identifier, serialize_purchase_order

router = APIRouter(prefix="/api/purchase-orders", tags=["Purchase Orders"])


@router.get("", response_model=list[PurchaseOrderOut])
def list_purchase_orders(
    po_status: PurchaseOrderStatus | None = Query(
        default=None, alias="status", description="Filter by purchase order status"
    ),
    component_id: str | None = Query(
        default=None, description="Filter by component ID, slug, or SKU"
    ),
    db: Session = Depends(get_db),
) -> list[PurchaseOrderOut]:
    query = db.query(PurchaseOrder).options(
        joinedload(PurchaseOrder.component),
        joinedload(PurchaseOrder.supplier),
    )

    if po_status:
        query = query.filter(PurchaseOrder.status == po_status)

    if component_id:
        component = find_component_by_identifier(db, component_id)
        if component is None:
            return []
        query = query.filter(PurchaseOrder.component_id == component.id)

    orders = query.order_by(PurchaseOrder.expected_arrival_date.asc()).all()
    return [serialize_purchase_order(po) for po in orders]
