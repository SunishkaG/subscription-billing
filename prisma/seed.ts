import bcrypt from "bcryptjs";
import { Prisma, PrismaClient, type BillingCycle, type InvoiceStatus, type TimelineEventType } from "@prisma/client";
import { getTodayIstDateString, parseDateOnly } from "../src/lib/timezone";
import { addAnchoredMonths, addDaysIso, getCurrentBillingPeriod } from "../src/services/billingPeriods";

function withSeedPoolParams(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const params: string[] = [];
  if (!url.includes("connect_timeout=")) params.push("connect_timeout=30");
  if (!url.includes("pool_timeout=")) params.push("pool_timeout=30");
  if (params.length === 0) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${params.join("&")}`;
}

const prisma = new PrismaClient({
  datasourceUrl: withSeedPoolParams(process.env.DATABASE_URL ?? process.env.DIRECT_URL),
});

function seedUuid(group: number, index: number): string {
  const g = String(group).padStart(4, "0");
  const n = String(index).padStart(12, "0");
  return `10000000-0000-4000-${g}-${n}`;
}

function istDateAtHourUtc(isoDate: string, istHour: number): Date {
  // IST is UTC+05:30
  const base = parseDateOnly(isoDate);
  const ms = base.getTime() + (istHour * 60 - 330) * 60 * 1000;
  return new Date(ms);
}

const PLANS: Array<{ name: string; monthly: string; annual: string }> = [
  { name: "Starter", monthly: "2999.00", annual: "29990.00" },
  { name: "Growth", monthly: "7999.00", annual: "79990.00" },
  { name: "Scale", monthly: "19999.00", annual: "199990.00" },
  { name: "Enterprise", monthly: "49999.00", annual: "499990.00" },
];

const CUSTOMERS = [
  "Aether Logistics", "Banyan Retail", "Cobalt Analytics", "Deccan Foods", "Elixir Health",
  "Finch Cloud", "Granite Robotics", "Horizon Freight", "Indus Bio", "Juniper Media",
  "Kaveri Textiles", "Lotus FinTech", "Monsoon Energy", "Narmada Agro", "Onyx Security",
  "Pinnacle Edu", "Quartz Systems", "Rivera Hospitality", "Saffron Labs", "TimberWorks",
  "Udaan Mobility", "Vanguard Legal", "Willow Commerce", "Xenon Compute", "Yamuna Infra",
  "Zenith Pharma", "Aravalli Motors", "BluePeak SaaS", "Cascade Marine", "Delta Packaging",
  "Echo Telecom", "Flora Organics", "Garuda Drones", "Helios Solar", "Ionix Grid",
  "Javelin Games", "Kite Payments", "Loom Studios", "Meridian Travel", "Nimbus Storage",
  "Orbit Space", "Pristine Care", "Quill Publishing", "Redwood Realty", "Solstice Apparel",
  "Terra Mining", "Unity Freight", "Vertex AI", "Wavefront Audio", "Xylo Chemicals",
  "Yonder Aviation", "Zephyr Cooling", "Alpine Dairy", "Beacon Insurance", "Crest Pharma",
  "Dusk Networks", "Emerald Gems", "Fusion Robotics", "Gale Wind", "Harbor Exports",
];

async function main() {
  const todayIst = getTodayIstDateString();
  console.log(`Seeding subscription-billing relative to IST date ${todayIst}...`);

  const adminPassHash = await bcrypt.hash("AdminDemo123!", 10);
  const managerPassHash = await bcrypt.hash("ManagerDemo123!", 10);

  const usersSpec = [
    {
      id: seedUuid(1, 1),
      email: "admin@billingdemo.local",
      name: "Priya Sharma",
      role: "BILLING_ADMIN" as const,
      passwordHash: adminPassHash,
    },
    {
      id: seedUuid(1, 2),
      email: "aarav@billingdemo.local",
      name: "Aarav Mehta",
      role: "ACCOUNT_MANAGER" as const,
      passwordHash: managerPassHash,
    },
    {
      id: seedUuid(1, 3),
      email: "neha@billingdemo.local",
      name: "Neha Kapoor",
      role: "ACCOUNT_MANAGER" as const,
      passwordHash: managerPassHash,
    },
    {
      id: seedUuid(1, 4),
      email: "rohan@billingdemo.local",
      name: "Rohan Verma",
      role: "ACCOUNT_MANAGER" as const,
      passwordHash: managerPassHash,
    },
  ];

  const users = [];
  for (const u of usersSpec) {
    const saved = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role, passwordHash: u.passwordHash },
      create: u,
    });
    users.push(saved);
  }

  const admin = users[0]!;
  const managers = users.slice(1);

  const subsData: Prisma.SubscriptionCreateManyInput[] = [];
  const collabsData: Prisma.SubscriptionCollaboratorCreateManyInput[] = [];
  const invoicesData: Prisma.InvoiceCreateManyInput[] = [];
  const creditNotesData: Prisma.CreditNoteCreateManyInput[] = [];
  const timelineData: Prisma.InvoiceTimelineEventCreateManyInput[] = [];

  const subscriptionsMeta: Array<{
    id: string;
    index: number;
    customerName: string;
    billingEmail: string;
    planName: string;
    billingCycle: BillingCycle;
    price: Prisma.Decimal;
    startDateIso: string;
    ownerId: string;
    archived: boolean;
  }> = [];

  const [todayY, todayM] = todayIst.split("-").map(Number);

  for (let i = 1; i <= 60; i += 1) {
    const subId = seedUuid(2, i);
    const customerName = CUSTOMERS[i - 1] ?? `Customer ${i}`;
    const slug = customerName.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const billingEmail = `billing@${slug}.example.com`;
    const plan = PLANS[(i - 1) % PLANS.length]!;
    const billingCycle: BillingCycle = i % 5 === 0 ? "ANNUAL" : "MONTHLY";
    const price = new Prisma.Decimal(billingCycle === "MONTHLY" ? plan.monthly : plan.annual);
    const owner = managers[(i - 1) % managers.length]!;
    const archived = i >= 55;

    let startDateIso: string;
    if (i === 54) {
      startDateIso = addDaysIso(todayIst, 5);
    } else if (billingCycle === "ANNUAL") {
      const anchorDay = 1 + ((i * 3) % 27);
      startDateIso = addAnchoredMonths((todayY ?? 2026) - 1, Math.max(1, (todayM ?? 11) - 1), anchorDay, 0);
      if (startDateIso > todayIst) {
        startDateIso = addAnchoredMonths(todayY ?? 2026, todayM ?? 11, anchorDay, -13);
      }
    } else {
      const anchorDay = i === 3 ? 31 : 1 + ((i * 2) % 28);
      const monthsBack = 3 + (i % 5);
      startDateIso = addAnchoredMonths(todayY ?? 2026, todayM ?? 11, anchorDay, -monthsBack);
    }

    subsData.push({
      id: subId,
      customerName,
      billingEmail,
      planName: plan.name,
      billingCycle,
      price,
      startDate: parseDateOnly(startDateIso),
      ownerId: owner.id,
      archivedAt: archived ? istDateAtHourUtc(addDaysIso(todayIst, -10), 11) : null,
    });

    if (i <= 18) {
      const collab1 = managers[i % managers.length]!;
      collabsData.push({ subscriptionId: subId, userId: collab1.id });
      if (i <= 6) {
        const collab2 = managers[(i + 1) % managers.length]!;
        collabsData.push({ subscriptionId: subId, userId: collab2.id });
      }
    }

    subscriptionsMeta.push({
      id: subId,
      index: i,
      customerName,
      billingEmail,
      planName: plan.name,
      billingCycle,
      price,
      startDateIso,
      ownerId: owner.id,
      archived,
    });
  }

  let invSeq = 1;
  function queueInvoice(opts: {
    sub: (typeof subscriptionsMeta)[number];
    periodStart: string;
    periodEnd: string;
    dueDate: string;
    status: InvoiceStatus;
    issuedAt?: Date;
    paidAt?: Date;
    voidedAt?: Date;
    voidReason?: string;
    dismissedAt?: Date;
    creditNote?: { amount: string; reason: string; createdAt: Date };
    note?: string;
  }) {
    const num = invSeq++;
    const invId = seedUuid(3, num);
    const invoiceNumber = `INV-${String(num).padStart(6, "0")}`;
    const isSnapshotted = opts.status !== "DRAFT";

    invoicesData.push({
      id: invId,
      invoiceNumber,
      subscriptionId: opts.sub.id,
      periodStart: parseDateOnly(opts.periodStart),
      periodEnd: parseDateOnly(opts.periodEnd),
      amount: opts.sub.price,
      dueDate: parseDateOnly(opts.dueDate),
      status: opts.status,
      issuedAt: opts.issuedAt ?? null,
      paidAt: opts.paidAt ?? null,
      voidedAt: opts.voidedAt ?? null,
      voidReason: opts.voidReason ?? null,
      snapshotCustomerName: isSnapshotted ? opts.sub.customerName : null,
      snapshotBillingEmail: isSnapshotted ? opts.sub.billingEmail : null,
      snapshotPlanName: isSnapshotted ? opts.sub.planName : null,
      snapshotBillingCycle: isSnapshotted ? opts.sub.billingCycle : null,
      alertDismissedAt: opts.dismissedAt ?? null,
      alertDismissedById: opts.dismissedAt ? admin.id : null,
      createdById: opts.sub.ownerId,
    });

    const createdAt = istDateAtHourUtc(opts.periodStart, 10);
    const addEv = (
      subIdx: number,
      eventType: TimelineEventType,
      extra: Partial<Prisma.InvoiceTimelineEventCreateManyInput>,
    ) => {
      timelineData.push({
        id: seedUuid(4, num * 10 + subIdx),
        invoiceId: invId,
        eventType,
        actorId: extra.actorId ?? admin.id,
        createdAt: extra.createdAt ?? createdAt,
        oldStatus: extra.oldStatus ?? null,
        newStatus: extra.newStatus ?? null,
        note: extra.note ?? null,
        creditNoteId: extra.creditNoteId ?? null,
        creditNoteAmount: extra.creditNoteAmount ?? null,
        creditNoteReason: extra.creditNoteReason ?? null,
      });
    };

    addEv(1, "CREATED", {
      actorId: opts.sub.ownerId,
      newStatus: "DRAFT",
      note: `Created invoice ${invoiceNumber}`,
    });

    if (opts.status === "ISSUED" || opts.status === "PAID") {
      addEv(2, "STATUS_CHANGED", {
        oldStatus: "DRAFT",
        newStatus: "ISSUED",
        createdAt: opts.issuedAt ?? createdAt,
      });
    }

    if (opts.status === "PAID") {
      addEv(3, "STATUS_CHANGED", {
        oldStatus: "ISSUED",
        newStatus: "PAID",
        createdAt: opts.paidAt ?? createdAt,
      });
    }

    if (opts.status === "VOID") {
      addEv(4, "STATUS_CHANGED", {
        oldStatus: "DRAFT",
        newStatus: "VOID",
        note: opts.voidReason ?? "Voided",
        createdAt: opts.voidedAt ?? createdAt,
      });
    }

    if (opts.creditNote) {
      const cnId = seedUuid(5, num);
      const cnDec = new Prisma.Decimal(opts.creditNote.amount);
      creditNotesData.push({
        id: cnId,
        invoiceId: invId,
        amount: cnDec,
        reason: opts.creditNote.reason,
        issuedById: admin.id,
        createdAt: opts.creditNote.createdAt,
      });
      addEv(5, "CREDIT_NOTE_ISSUED", {
        creditNoteId: cnId,
        creditNoteAmount: cnDec,
        creditNoteReason: opts.creditNote.reason,
        createdAt: opts.creditNote.createdAt,
      });
    }

    if (opts.note) {
      addEv(6, "NOTE_ADDED", {
        actorId: opts.sub.ownerId,
        note: opts.note,
        createdAt: istDateAtHourUtc(addDaysIso(opts.periodStart, 2), 15),
      });
    }
  }

  const weekDayOffsets = [0, 2, 7, 10, 21, 24, 28, 35, 38, 42, 49, 52];

  for (const sub of subscriptionsMeta) {
    if (sub.index === 54) continue;
    const current = getCurrentBillingPeriod(sub.startDateIso, sub.billingCycle, todayIst);
    if (!current.ok) continue;

    if (sub.startDateIso < current.periodStart && sub.index <= 42) {
      const prevEnd = addDaysIso(current.periodStart, -1);
      const [py, pm, pd] = prevEnd.split("-").map(Number);
      const prevStartCandidate =
        sub.billingCycle === "MONTHLY"
          ? addAnchoredMonths(py ?? 2026, pm ?? 10, pd ?? 1, -1)
          : addAnchoredMonths(py ?? 2026, pm ?? 10, pd ?? 1, -12);
      const prevStart =
        sub.startDateIso > prevStartCandidate ? sub.startDateIso : addDaysIso(prevStartCandidate, 1);

      if (prevStart <= prevEnd) {
        const offsetDays = weekDayOffsets[(sub.index - 1) % weekDayOffsets.length] ?? 7;
        const paidDay = addDaysIso(todayIst, -offsetDays);
        const paidAt = istDateAtHourUtc(paidDay, 14);
        const issuedAt = istDateAtHourUtc(addDaysIso(paidDay, -5), 10);
        const creditNote =
          sub.index <= 4
            ? {
                amount: sub.price.mul(new Prisma.Decimal("0.15")).toFixed(2),
                reason:
                  sub.index % 2 === 0
                    ? "SLA downtime credit adjustment"
                    : "Billing tier overcharge credit",
                createdAt: istDateAtHourUtc(todayIst, 12),
              }
            : undefined;

        queueInvoice({
          sub,
          periodStart: prevStart,
          periodEnd: prevEnd,
          dueDate: addDaysIso(prevStart, 14),
          status: "PAID",
          issuedAt,
          paidAt,
          creditNote,
          note: sub.index <= 5 ? "Payment received via NEFT; reconciled by finance." : undefined,
        });
      }
    }

    if (sub.archived) {
      const prevEnd = addDaysIso(current.periodStart, -1);
      if (sub.startDateIso <= prevEnd) {
        queueInvoice({
          sub,
          periodStart: sub.startDateIso,
          periodEnd: prevEnd,
          dueDate: addDaysIso(sub.startDateIso, 14),
          status: sub.index % 2 === 0 ? "PAID" : "VOID",
          issuedAt: sub.index % 2 === 0 ? istDateAtHourUtc(sub.startDateIso, 10) : undefined,
          paidAt: sub.index % 2 === 0 ? istDateAtHourUtc(addDaysIso(todayIst, -25), 11) : undefined,
          voidedAt: sub.index % 2 !== 0 ? istDateAtHourUtc(addDaysIso(todayIst, -12), 16) : undefined,
          voidReason: sub.index % 2 !== 0 ? "Subscription archived prior to renewal" : undefined,
        });
      }
      continue;
    }

    if (sub.index >= 44 && sub.index <= 53) continue;

    if (sub.index <= 8) {
      queueInvoice({
        sub,
        periodStart: current.periodStart,
        periodEnd: current.periodEnd,
        dueDate: addDaysIso(todayIst, -(2 + sub.index)),
        status: "ISSUED",
        issuedAt: istDateAtHourUtc(current.periodStart, 10),
        dismissedAt: sub.index === 8 ? istDateAtHourUtc(todayIst, 9) : undefined,
        note: sub.index === 1 ? "Follow-up email sent to accounts payable." : undefined,
      });
    } else if (sub.index <= 18) {
      queueInvoice({
        sub,
        periodStart: current.periodStart,
        periodEnd: current.periodEnd,
        dueDate: addDaysIso(todayIst, 5 + (sub.index % 10)),
        status: "ISSUED",
        issuedAt: istDateAtHourUtc(todayIst, 10),
      });
    } else if (sub.index <= 28) {
      queueInvoice({
        sub,
        periodStart: current.periodStart,
        periodEnd: current.periodEnd,
        dueDate: current.dueDate,
        status: "PAID",
        issuedAt: istDateAtHourUtc(current.periodStart, 10),
        paidAt: istDateAtHourUtc(todayIst, 11),
      });
    } else if (sub.index <= 36) {
      queueInvoice({
        sub,
        periodStart: current.periodStart,
        periodEnd: current.periodEnd,
        dueDate: current.dueDate,
        status: "DRAFT",
      });
    } else {
      queueInvoice({
        sub,
        periodStart: current.periodStart,
        periodEnd: current.periodEnd,
        dueDate: current.dueDate,
        status: "VOID",
        voidedAt: istDateAtHourUtc(todayIst, 15),
        voidReason: "Draft generated with incorrect PO reference",
      });
    }
  }

  await prisma.subscription.createMany({ data: subsData, skipDuplicates: true });
  await prisma.subscriptionCollaborator.createMany({ data: collabsData, skipDuplicates: true });
  await prisma.invoice.createMany({ data: invoicesData, skipDuplicates: true });
  await prisma.creditNote.createMany({ data: creditNotesData, skipDuplicates: true });
  await prisma.invoiceTimelineEvent.createMany({ data: timelineData, skipDuplicates: true });

  console.log(
    `Seed complete: ${users.length} users, ${subsData.length} subscriptions, ${invoicesData.length} invoices, ${creditNotesData.length} credit notes, ${timelineData.length} timeline events.`,
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
