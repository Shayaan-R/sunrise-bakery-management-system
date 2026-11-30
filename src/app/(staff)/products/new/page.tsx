import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ProductForm } from "../product-form";

export default async function NewProduct() {
  await requirePermission("products.manage");
  const categories = await prisma.productCategory.findMany({ orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="Add product" back={{ href: "/products", label: "Product catalogue" }} />
      <Card className="max-w-3xl"><CardContent><ProductForm categories={categories} canChangePrice /></CardContent></Card>
    </>
  );
}
