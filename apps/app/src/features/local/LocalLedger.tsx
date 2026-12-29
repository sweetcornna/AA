import { computeBalances, formatMoney, minimizeTransfers } from "@aa/shared";
import type { SplitType, Transfer } from "@aa/shared";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  Dialog,
  GroupLabel,
  Hero,
  Icon,
  Input,
  LargeTitle,
  NavBar,
  Segmented,
} from "../../components/ui";
import { newBook, newExpense, readBooks, storageKey } from "./ledger";
import type { Book, Entry } from "./ledger";

type Panel =
  | "new"
  | "member"
  | "expense"
  | "delete"
  | { remove: Entry }
  | { pay: Transfer };

const storageError =
  "无法访问本机账本。请检查应用或浏览器的存储权限和可用空间。";
const localOnly =
  "只保存在本机，不会上传或同步。清除应用或浏览器数据会移除账本。";

function NewBookFields() {
  return (
    <>
      <label>
        账本名称
        <Input required name="name" placeholder="例如，周末出游" />
      </label>
      <label>
        成员
        <Input required name="members" placeholder="我、小林、阿雨" />
      </label>
      <p className="balance-label">
        用顿号或逗号分隔。一个人记账时只填自己就好。
      </p>
      <label>
        币种
        <select className="field-input" name="currency">
          {["CNY", "USD", "EUR", "JPY", "HKD", "GBP"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <Button type="submit">创建账本</Button>
    </>
  );
}

function ExpenseFields({
  book,
  mode,
  setMode,
}: {
  book: Book;
  mode: SplitType;
  setMode: (mode: SplitType) => void;
}) {
  return (
    <>
      <label>
        用途
        <Input name="title" placeholder="例如，晚餐" required />
      </label>
      <label>
        金额（{book.currency}）
        <Input name="amount" inputMode="decimal" placeholder="0" required />
      </label>
      <label>
        谁付的钱
        <select name="payer" className="field-input">
          {book.members.map((member) => (
            <option key={member}>{member}</option>
          ))}
        </select>
      </label>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: "equal", label: "平均" },
          { value: "exact", label: "按金额" },
          { value: "shares", label: "按份额" },
        ]}
      />
      <fieldset>
        <legend className="balance-label">参与分摊的人</legend>
        {book.members.map((member, i) => (
          <div
            key={member}
            className="flex min-h-11 items-center justify-between gap-2"
          >
            <label className="flex min-w-0 items-center gap-2 break-all">
              <input
                type="checkbox"
                name="member"
                value={member}
                defaultChecked
              />
              {member}
            </label>
            {mode !== "equal" && (
              <Input
                key={mode}
                name={"share-" + i}
                inputMode="decimal"
                className="max-w-28 text-right"
                aria-label={member + (mode === "exact" ? "的金额" : "的份额")}
                defaultValue={mode === "shares" ? "1" : ""}
                placeholder="金额"
              />
            )}
          </div>
        ))}
      </fieldset>
      <Button type="submit">保存账单</Button>
    </>
  );
}

function BookDetail({
  book,
  show,
}: {
  book: Book;
  show: (panel: Panel) => void;
}) {
  const expenses = book.entries.filter((entry) => entry.kind === "expense");
  const settlements = book.entries.filter(
    (entry) => entry.kind === "settlement",
  );
  const transfers = minimizeTransfers(computeBalances(expenses, settlements));
  const money = (value: number) => formatMoney(value, book.currency);
  return (
    <>
      <Hero>
        <p className="balance-label">累计支出 · {expenses.length} 笔</p>
        <p className="balance-amount tnum">
          {money(expenses.reduce((sum, entry) => sum + entry.amountMinor, 0))}
        </p>
        <Button onClick={() => show("expense")}>
          <Icon name="plus" size={18} />
          记一笔
        </Button>
      </Hero>
      <div className="my-3 flex items-center justify-between gap-3">
        <span className="min-w-0 break-all text-sm">
          {book.members.join("、")}
        </span>
        <Button
          variant="plain"
          className="shrink-0"
          onClick={() => show("member")}
        >
          添加成员
        </Button>
      </div>
      <GroupLabel>结算建议</GroupLabel>
      <Card className="mb-6">
        {transfers.length === 0 && (
          <p className="list-row text-sm">目前没有待结算的款项</p>
        )}
        {transfers.map((transfer) => (
          <div
            className="list-row"
            key={JSON.stringify([transfer.from, transfer.to])}
          >
            <div className="min-w-0 flex-1 break-all">
              <p className="row-title">
                {transfer.from} → {transfer.to}
              </p>
              <p className="tnum">{money(transfer.amount)}</p>
            </div>
            <Button
              variant="secondary"
              className="shrink-0"
              onClick={() => show({ pay: transfer })}
            >
              已还款
            </Button>
          </div>
        ))}
      </Card>
      <GroupLabel>明细</GroupLabel>
      <Card>
        {!book.entries.length && (
          <p className="list-row text-sm">
            记下第一笔支出后，这里会显示分摊明细。
          </p>
        )}
        {book.entries.map((entry) => (
          <details
            key={entry.id}
            className="border-b border-[var(--separator)] last:border-0"
          >
            <summary className="list-row cursor-pointer">
              <div className="min-w-0 flex-1 break-all">
                <p className="row-title">
                  {entry.kind === "expense" ? entry.title : "还款"}
                </p>
                <p className="row-description">
                  {entry.kind === "expense"
                    ? entry.payerId + " 付款"
                    : entry.fromUser + " → " + entry.toUser}
                  {" · "}
                  {new Date(entry.time).toLocaleDateString()}
                </p>
              </div>
              <span className="row-amount tnum">
                {money(entry.amountMinor)}
              </span>
              <Icon name="chevron" size={16} />
            </summary>
            <div className="px-5 pb-3">
              {entry.kind === "expense" &&
                entry.splits.map((split) => (
                  <p
                    className="flex justify-between gap-4 py-1 text-sm"
                    key={split.userId}
                  >
                    <span className="break-all">{split.userId}</span>
                    <span className="tnum">{money(split.owedMinor)}</span>
                  </p>
                ))}
              <Button variant="plain" onClick={() => show({ remove: entry })}>
                撤销这笔记录
              </Button>
            </div>
          </details>
        ))}
      </Card>
      <Button variant="plain" className="mt-6" onClick={() => show("delete")}>
        删除本机账本
      </Button>
    </>
  );
}

function loadBooks() {
  try {
    return readBooks();
  } catch {
    return null;
  }
}

export default function LocalLedger() {
  const [books, setBooks] = useState(loadBooks);
  const [params, setParams] = useSearchParams();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [mode, setMode] = useState<SplitType>("equal");
  const [error, setError] = useState("");
  const book = books?.find((item) => item.id === params.get("book"));

  useEffect(() => {
    function update(event: StorageEvent) {
      if (event.key && event.key !== storageKey) return;
      setBooks(loadBooks());
      setPanel(null);
    }
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);

  function show(next: Panel | null) {
    setMode("equal");
    setError("");
    setPanel(next);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!panel || !books) return;
    const form = new FormData(event.currentTarget);
    let next: Book[];
    let target: string | undefined;
    try {
      if (panel === "new") {
        const created = newBook(form);
        next = [created, ...books];
        target = created.id;
      } else if (!book) {
        return;
      } else if (panel === "delete") {
        next = books.filter((item) => item !== book);
        target = "";
      } else {
        const changed = { ...book };
        if (panel === "member") {
          const name = String(form.get("member")).trim();
          if (!name || book.members.includes(name))
            throw new Error("请填一个还没使用过的称呼。");
          changed.members = [...book.members, name];
        } else if (panel === "expense") {
          changed.entries = [newExpense(book, form, mode), ...book.entries];
        } else if ("pay" in panel) {
          const { from, to, amount } = panel.pay;
          changed.entries = [
            {
              id: crypto.randomUUID(),
              time: Date.now(),
              kind: "settlement",
              fromUser: from,
              toUser: to,
              amountMinor: amount,
            },
            ...book.entries,
          ];
        } else {
          changed.entries = book.entries.filter(
            (entry) => entry.id !== panel.remove.id,
          );
        }
        next = books.map((item) => (item === book ? changed : item));
      }
    } catch (cause) {
      setError((cause as Error).message);
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setError(storageError);
      return;
    }
    setBooks(next);
    show(null);
    if (target !== undefined)
      setParams(target ? { book: target } : {}, { replace: true });
  }

  const heading =
    panel === "new"
      ? "新建本机账本"
      : panel === "member"
        ? "添加成员"
        : panel === "expense"
          ? "记一笔"
          : panel === "delete"
            ? "删除账本"
            : panel && "pay" in panel
              ? "确认已还款"
              : "撤销记录";

  return (
    <main className="page-form">
      <NavBar
        title="本机账本"
        onBack={book ? () => setParams({}) : undefined}
        backLabel="全部"
        right={
          <Link style={{ color: "var(--blue)" }} to="/">
            云端版
          </Link>
        }
      />
      <div className="page">
        {!books ? (
          <p role="alert">{storageError}</p>
        ) : book ? (
          <>
            <LargeTitle title={book.name} />
            <BookDetail book={book} show={show} />
          </>
        ) : (
          <>
            <LargeTitle title="我的账本" />
            <Hero>
              <p className="mb-4 text-sm">{localOnly}</p>
              <Button onClick={() => show("new")}>
                <Icon name="plus" size={18} />
                新建账本
              </Button>
            </Hero>
            {books.length > 0 && (
              <Card className="mt-6">
                {books.map((item) => (
                  <button
                    className="list-row w-full text-left"
                    key={item.id}
                    onClick={() => setParams({ book: item.id })}
                  >
                    <div className="min-w-0 flex-1 break-all">
                      <p className="row-title">{item.name}</p>
                      <p className="row-description">
                        {item.members.length} 人 · {item.entries.length} 条记录
                      </p>
                    </div>
                    <span className="currency-badge">{item.currency}</span>
                    <Icon name="chevron" size={18} />
                  </button>
                ))}
              </Card>
            )}
          </>
        )}
      </div>
      <Dialog title={heading} open={!!panel} onClose={() => show(null)}>
        <form key={heading} onSubmit={save} className="grid gap-4 text-sm">
          {panel === "new" && <NewBookFields />}
          {book && panel === "member" && (
            <>
              <Input name="member" placeholder="新成员称呼" required />
              <p>新成员只参与之后的分摊。</p>
              <Button type="submit">确认添加</Button>
            </>
          )}
          {book && panel === "expense" && (
            <ExpenseFields book={book} mode={mode} setMode={setMode} />
          )}
          {book && panel === "delete" && (
            <>
              <p>
                确定删除「{book.name}」和其中全部 {book.entries.length}{" "}
                条记录？删除后无法恢复。
              </p>
              <Button type="submit" variant="danger">
                确认删除
              </Button>
            </>
          )}
          {book &&
            panel &&
            typeof panel === "object" &&
            ("pay" in panel ? (
              <>
                <p>
                  {panel.pay.from} 已向 {panel.pay.to} 支付{" "}
                  {formatMoney(panel.pay.amount, book.currency)}
                  ？这里只记录还款，不会发起转账。
                </p>
                <Button type="submit">记录还款</Button>
              </>
            ) : (
              <>
                <p>
                  撤销这笔{" "}
                  {formatMoney(panel.remove.amountMinor, book.currency)}{" "}
                  的记录后，将重新计算结算建议。
                </p>
                <Button type="submit" variant="danger">
                  确认撤销
                </Button>
              </>
            ))}
          {error && (
            <p role="alert" style={{ color: "var(--red)" }}>
              {error}
            </p>
          )}
        </form>
      </Dialog>
    </main>
  );
}
