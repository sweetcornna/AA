import { computeSplit, fractionDigitsFor, toMinor } from "@aa/shared";
import type { ExpenseRecord, SettlementRecord, SplitType } from "@aa/shared";

export type Entry = { id: string; time: number } & (
  | ({ kind: "expense"; title: string } & ExpenseRecord)
  | ({ kind: "settlement" } & SettlementRecord)
);

export interface Book {
  id: string;
  name: string;
  currency: string;
  members: string[];
  entries: Entry[];
}

export const storageKey = "aa.local.books.v1";

export function readBooks(): Book[] {
  return JSON.parse(localStorage.getItem(storageKey) ?? "[]");
}

export function newBook(form: FormData): Book {
  const name = String(form.get("name")).trim();
  const members = String(form.get("members"))
    .split(/[,，、\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!name || !members.length) throw new Error("请填写账本名称和成员。");
  if (members.length !== new Set(members).size)
    throw new Error("成员重名了，请用不同的称呼区分。");
  return {
    id: crypto.randomUUID(),
    name,
    currency: String(form.get("currency")),
    members,
    entries: [],
  };
}

function parseMoney(input: string, currency: string): number {
  const digits = fractionDigitsFor(currency);
  const valid = digits === 0 ? /^\d+$/ : /^\d+(\.\d{1,2})?$/;
  if (!valid.test(input))
    throw new Error(digits ? "金额最多保留两位小数。" : "这个币种请填写整数。");
  const value = toMinor(Number(input), digits);
  if (!Number.isSafeInteger(value))
    throw new Error("金额超出可精确记账的范围。");
  return value;
}

export function newExpense(book: Book, form: FormData, mode: SplitType): Entry {
  const title = String(form.get("title")).trim();
  const amountMinor = parseMoney(
    String(form.get("amount")).trim(),
    book.currency,
  );
  const payerId = String(form.get("payer"));
  const participantIds = form.getAll("member").map(String);
  if (!title || !amountMinor) throw new Error("请填写用途和大于零的金额。");
  if (!participantIds.length) throw new Error("请选择至少一位分摊成员。");

  const shares = participantIds.map((userId) => ({
    userId,
    value: String(
      form.get("share-" + book.members.indexOf(userId)) ?? "",
    ).trim(),
  }));
  const exact =
    mode === "exact"
      ? shares.map(({ userId, value }) => ({
          userId,
          amountMinor: parseMoney(value, book.currency),
        }))
      : undefined;
  if (
    exact &&
    exact.reduce((sum, s) => sum + s.amountMinor, 0) !== amountMinor
  ) {
    throw new Error("各人分摊金额相加要等于总金额。");
  }
  const weights =
    mode === "shares"
      ? shares.map(({ userId, value }) => ({ userId, weight: Number(value) }))
      : undefined;
  if (
    weights?.some(
      ({ weight }) =>
        !Number.isFinite(weight) ||
        weight <= 0 ||
        !Number.isSafeInteger(Math.ceil(weight * amountMinor)),
    )
  ) {
    throw new Error("请为每位分摊成员填写有效的正数份额。");
  }
  const allocation = computeSplit({
    total: amountMinor,
    splitType: mode,
    participantIds,
    exact,
    weights,
  });
  return {
    id: crypto.randomUUID(),
    time: Date.now(),
    kind: "expense",
    title,
    payerId,
    amountMinor,
    splits: Array.from(allocation, ([userId, owedMinor]) => ({
      userId,
      owedMinor,
    })),
  };
}
