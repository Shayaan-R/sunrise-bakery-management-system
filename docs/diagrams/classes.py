C = {
 "User": (["id: int","username: string","fullName: string","passwordHash: string","role: Role","isActive: bool"],["can(permission): bool","authenticate(password): bool"]),
 "Customer": (["id: int","fullName: string","phone: string","email: string?"],["placeOrder(lines, collectionAt)"]),
 "ProductCategory": (["id: int","name: string"],[]),
 "Product": (["id: int","code: string {unique}","name: string","sellingPrice: Decimal","isActive: bool","trackStock: bool","stockQty: int"],["changePrice(newPrice, user)","changeStock(delta, type, ref)","deactivate()"]),
 "Supplier": (["id: int","name: string {unique}","contactPerson: string","phone, email, address"],[]),
 "Ingredient": (["id: int","code: string {unique}","unit: string","currentQty: Decimal","reorderLevel: Decimal"],["usableQuantity(): Decimal","consume(qty) «FEFO»","adjust(delta, reason, user)","isLowStock(): bool"]),
 "IngredientDelivery": (["id: int","reference: string {unique}","deliveryDate: Date"],["record(lines)"]),
 "IngredientBatch": (["batchNumber: string","quantityReceived: Decimal","quantityRemaining: Decimal","expiryDate: Date?"],["isExpired(): bool","daysToExpiry(): int"]),
 "Recipe": (["id: int","name: string","standardYield: int","isActive: bool"],["estimateRequirements(qty): Requirement[]"]),
 "RecipeIngredient": (["quantity: Decimal"],[]),
 "ProductionBatch": (["batchCode: string {unique}","plannedQty: int","actualQty: int?","wasteQty: int","productionDate: Date","status: ProductionStatus"],["start()","complete(actual, waste, usage)"]),
 "ProductionIngredientUsage": (["quantityUsed: Decimal"],[]),
 "StockMovement": (["itemType: StockItemType","movementType: MovementType","quantity: Decimal","balanceAfter: Decimal","reference, reason","createdAt: DateTime"],[]),
 "CustomerOrder": (["reference: string {unique}","collectionAt: DateTime","totalCost: Decimal","status: OrderStatus","isSpecial: bool","cakeSize, flavour, designNotes","preparationConfirmed: bool"],["changeStatus(to)","confirmPreparation()","cancel(reason)"]),
 "OrderItem": (["quantity: int","unitPrice: Decimal"],["lineTotal(): Decimal"]),
 "Sale": (["reference: string {unique}","saleDate: DateTime","total: Decimal","paymentMethod: PaymentMethod"],["record(lines)"]),
 "SaleItem": (["quantity: int","unitPrice: Decimal"],["lineTotal(): Decimal"]),
 "SystemSetting": (["customerAccessEnabled: bool","nearExpiryDays: int","updatedAt: DateTime"],["update(values, admin)"]),
 "AuditLog": (["action: string","entity, entityId","details: JSON","createdAt: DateTime"],[]),
}
def node(n,a,m):
    esc=lambda s:s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("«","&laquo;").replace("»","&raquo;")
    at="<br/>".join(esc(x) for x in a) + '<br align="left"/>'
    me=("<br/>".join("+ "+esc(x) for x in m) + '<br align="left"/>') if m else " "
    return f'{n} [label=<<table border="0" cellborder="1" cellspacing="0" cellpadding="4" color="#1F3A5F"><tr><td bgcolor="#1F3A5F"><font color="white"><b>{n}</b></font></td></tr><tr><td align="left" balign="left">{at}</td></tr><tr><td align="left" balign="left" bgcolor="#F4F8FC">{me}</td></tr></table>>];'
E=[("ProductCategory","Product","1","*","categorises"),("Product","Recipe","1","*",""),("Recipe","RecipeIngredient","1","1..*","◆"),("Ingredient","RecipeIngredient","1","*",""),
   ("Supplier","Ingredient","0..1","*","supplies"),("Supplier","IngredientDelivery","1","*",""),("IngredientDelivery","IngredientBatch","1","1..*","◆"),("Ingredient","IngredientBatch","1","*",""),
   ("Recipe","ProductionBatch","1","*","used by"),("Product","ProductionBatch","1","*",""),("ProductionBatch","ProductionIngredientUsage","1","*","◆"),("IngredientBatch","ProductionIngredientUsage","1","*",""),
   ("Customer","CustomerOrder","1","*","places"),("CustomerOrder","OrderItem","1","1..*","◆"),("Product","OrderItem","1","*",""),("Sale","SaleItem","1","1..*","◆"),("Product","SaleItem","1","*",""),
   ("User","Sale","1","*","records"),("User","ProductionBatch","1","*","responsible"),("User","AuditLog","1","*","performs"),("User","SystemSetting","0..1","*","last changed by"),("User","Customer","0..1","0..1","login"),("User","StockMovement","1","*",""),("Ingredient","StockMovement","0..1","*",""),("Product","StockMovement","0..1","*","")]
out=['digraph C {','graph [rankdir=TB, nodesep=0.3, ranksep=0.55, pad=0.2, splines=spline];','node [shape=plain, fontname="Helvetica", fontsize=9];','edge [color="#1F3A5F", fontname="Helvetica", fontsize=8, arrowhead=none];']
for n,(a,m) in C.items(): out.append(node(n,a,m))
for a,b,ta,hb,l in E:
    comp = l=="◆"
    out.append(f'{a} -> {b} [taillabel="{ta}", headlabel="{hb}", label="{"" if comp else l}"{", dir=back, arrowtail=diamond" if comp else ""}];')
enums='''enums [label=<<table border="0" cellborder="1" cellspacing="0" cellpadding="4" color="#1F3A5F"><tr><td bgcolor="#64748B"><font color="white"><b>&laquo;enumerations&raquo;</b></font></td></tr><tr><td align="left" balign="left">Role: ADMIN, MANAGER, PRODUCTION, SALES, INVENTORY, CUSTOMER<br/>OrderStatus: RECEIVED, CONFIRMED, IN_PREPARATION,<br/>    READY_FOR_COLLECTION, COLLECTED, CANCELLED<br/>ProductionStatus: PLANNED, IN_PROGRESS, COMPLETED<br/>MovementType: DELIVERY, PRODUCTION_USE, PRODUCTION_OUTPUT, SALE,<br/>    ORDER_FULFILMENT, ORDER_RETURN, WASTE, ADJUSTMENT<br/>PaymentMethod: CASH, CARD, BANK_TRANSFER, OTHER<br align="left"/></td></tr></table>>];'''
out.append(enums); out.append("}")
open("classes.dot","w").write("\n".join(out))
