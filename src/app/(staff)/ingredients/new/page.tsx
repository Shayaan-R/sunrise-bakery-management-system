import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { IngredientForm } from "../ingredient-form";

export default async function NewIngredient() {
  await requirePermission("ingredients.manage");
  const suppliers = await prisma.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="Add ingredient" description="Stock is added when you record a delivery" back={{ href: "/ingredients", label: "Ingredients" }} />
      <Card className="max-w-3xl"><CardContent><IngredientForm suppliers={suppliers} /></CardContent></Card>
    </>
  );
}
