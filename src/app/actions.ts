// Module owner: shared by all members. Practice project, written with AI assistance.
"use server";

// Server actions: the only way a form reaches the services.
// Each one identifies the signed-in user, passes the form data to a service, and returns a result the form can show.
// Validation, permissions and transactions live in the services.

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { OrderStatus } from "@prisma/client";
import { currentUser, startSession, endSession, HOME, type Actor } from "@/lib/auth";
import { RuleError, type ActionResult } from "@/lib/utils";
import { AdminService } from "@/services/AdminService";
import { ProductService } from "@/services/ProductService";
import { InventoryService } from "@/services/InventoryService";
import { ProductionService } from "@/services/ProductionService";
import { OrderService } from "@/services/OrderService";
import { SalesService } from "@/services/SalesService";

function failure(e: unknown): ActionResult {
  if (e instanceof RuleError) return { ok: false, message: e.message };
  if (e instanceof ZodError) {
    const errors: Record<string, string> = {};
    for (const issue of e.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, message: e.issues[0].message, errors };
  }
  console.error(e);
  return { ok: false, message: "Something went wrong. Nothing was saved." };
}

/** Runs a service call for the signed-in user and turns the outcome into a result for the form. */
async function run(fn: (actor: Actor) => Promise<string | ActionResult>): Promise<ActionResult> {
  try {
    const actor = await currentUser();
    if (!actor) return { ok: false, message: "Your session has ended. Sign in again.", redirect: "/login" };
    const out = await fn(actor);
    revalidatePath("/", "layout");
    return typeof out === "string" ? { ok: true, message: out } : out;
  } catch (e) {
    return failure(e);
  }
}

/** Form fields as a plain object. Line items arrive as JSON in the "lines" field. */
function fields(fd: FormData) {
  const data: Record<string, unknown> = Object.fromEntries(fd);
  if (typeof data.lines === "string") data.lines = JSON.parse(data.lines);
  return data;
}

// Sign in, register, sign out
export async function login(fd: FormData): Promise<ActionResult> {
  try {
    const user = await AdminService.login(fields(fd));
    await startSession(user.id);
    return { ok: true, message: `Signed in as ${user.name}.`, redirect: HOME[user.role] };
  } catch (e) {
    return failure(e);
  }
}

export async function register(fd: FormData): Promise<ActionResult> {
  try {
    const user = await AdminService.registerCustomer(fields(fd));
    await startSession(user.id);
    return { ok: true, message: "Your account has been created.", redirect: "/shop" };
  } catch (e) {
    return failure(e);
  }
}

export async function logout(): Promise<ActionResult> {
  await endSession();
  return { ok: true, message: "Signed out.", redirect: "/login" };
}

// Product catalogue
export async function saveProduct(fd: FormData) {
  return run(async (actor) => {
    await ProductService.saveProduct(actor, fields(fd));
    return "Product saved.";
  });
}

export async function saveCategory(fd: FormData) {
  return run(async (actor) => {
    await ProductService.saveCategory(actor, fields(fd));
    return "Category saved.";
  });
}

export async function setProductActive(fd: FormData) {
  return run(async (actor) => {
    const active = fd.get("active") === "true";
    await ProductService.setActive(actor, Number(fd.get("id")), active);
    return active ? "Product reactivated." : "Product deactivated.";
  });
}

// Ingredients and suppliers
export async function saveSupplier(fd: FormData) {
  return run(async (actor) => {
    await InventoryService.saveSupplier(actor, fields(fd));
    return "Supplier saved.";
  });
}

export async function saveIngredient(fd: FormData) {
  return run(async (actor) => {
    await InventoryService.saveIngredient(actor, fields(fd));
    return "Ingredient saved.";
  });
}

export async function receiveDelivery(fd: FormData) {
  return run(async (actor) => {
    const reference = await InventoryService.receiveDelivery(actor, fields(fd));
    return `Delivery ${reference} recorded and stock updated.`;
  });
}

export async function writeOffProduct(fd: FormData) {
  return run(async (actor) => `Written off. Reference ${await ProductService.writeOff(actor, fields(fd))}.`);
}

export async function adjustStock(fd: FormData) {
  return run(async (actor) => {
    await InventoryService.adjustStock(actor, fields(fd));
    return "Stock adjustment recorded.";
  });
}

// Production
export async function saveRecipe(fd: FormData) {
  return run(async (actor) => {
    await ProductionService.saveRecipe(actor, fields(fd));
    return "Recipe saved as the active recipe for this product.";
  });
}

export async function planBatch(fd: FormData) {
  return run(async (actor) => {
    const { reference, warning } = await ProductionService.planBatch(actor, fields(fd));
    return `Batch ${reference} added to the plan.${warning ? ` ${warning}` : ""}`;
  });
}

export async function startBatch(fd: FormData) {
  return run(async (actor) => {
    await ProductionService.startBatch(actor, Number(fd.get("id")));
    return "Batch started.";
  });
}

export async function completeBatch(fd: FormData) {
  return run(async (actor) => {
    const data = fields(fd);
    const usage = Object.entries(data).filter(([k]) => k.startsWith("usage_")).map(([k, v]) => ({ ingredientId: k.slice(6), quantity: v === "" ? undefined : v }));
    await ProductionService.completeBatch(actor, { ...data, usage });
    return "Batch finalised. Ingredient and product stock updated.";
  });
}

export async function cancelBatch(fd: FormData) {
  return run(async (actor) => {
    await ProductionService.cancelBatch(actor, Number(fd.get("id")));
    return "Batch cancelled.";
  });
}

// Customer orders
export async function createOrder(fd: FormData) {
  return run(async (actor) => {
    const order = await OrderService.createOrder(actor, fields(fd));
    const redirect = actor.role === "CUSTOMER" ? "/shop?tab=orders" : `/orders/${order.id}`;
    return { ok: true, message: `Order ${order.reference} created.`, redirect };
  });
}

export async function setItemPrepared(fd: FormData) {
  return run(async (actor) => {
    const prepared = fd.get("prepared") === "true";
    await OrderService.setPrepared(actor, Number(fd.get("id")), prepared);
    return prepared ? "Item confirmed as prepared." : "Item marked as not prepared.";
  });
}

export async function prepareAllItems(fd: FormData) {
  return run(async (actor) => {
    const count = await OrderService.prepareAll(actor, Number(fd.get("id")));
    return count ? `${count} item(s) confirmed as prepared.` : "Every item was already prepared.";
  });
}

export async function changeOrderStatus(fd: FormData) {
  return run(async (actor) => {
    await OrderService.changeStatus(actor, Number(fd.get("id")), String(fd.get("status")) as OrderStatus);
    return "Order status updated.";
  });
}

export async function cancelOrder(fd: FormData) {
  return run(async (actor) => {
    await OrderService.cancel(actor, Number(fd.get("id")), fd.get("reason"));
    return "Order cancelled.";
  });
}

// Counter sales
export async function recordSale(fd: FormData) {
  return run(async (actor) => {
    const sale = await SalesService.recordSale(actor, fields(fd));
    return `Sale ${sale.reference} recorded.`;
  });
}

// Administration
export async function changePassword(fd: FormData) {
  return run(async (actor) => {
    await AdminService.changePassword(actor, fields(fd));
    return "Password changed.";
  });
}

export async function saveCustomer(fd: FormData) {
  return run(async (actor) => {
    await AdminService.saveCustomer(actor, fields(fd));
    return "Customer account saved.";
  });
}

export async function saveUser(fd: FormData) {
  return run(async (actor) => {
    await AdminService.saveUser(actor, fields(fd));
    return "User account saved.";
  });
}

export async function saveSettings(fd: FormData) {
  return run(async (actor) => {
    await AdminService.saveSettings(actor, fields(fd));
    return "Settings saved.";
  });
}
