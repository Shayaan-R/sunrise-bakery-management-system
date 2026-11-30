import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";

export default async function NewProduct() {
  await requirePermission("products.manage");
  const categories = await prisma.productCategory.findMany({ orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="Add product" actions={<Link href="/products" className="btn-secondary">Back to catalogue</Link>} />
      <div className="card card-pad max-w-3xl"><ProductForm categories={categories} canChangePrice /></div>
    </>
  );
}
