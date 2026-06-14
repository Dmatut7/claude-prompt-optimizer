import React, { useEffect, useState } from "react";
import { theme } from "../theme/theme.ts";
import { OrdersTable, type OrderRow } from "../components/OrdersTable.tsx";

/**
 * 仪表盘页:顶部统计 + 订单表格。样式比较朴素。
 */
export function Dashboard({ token }: { token: string }) {
  const [rows, setRows] = useState<OrderRow[]>([]);

  useEffect(() => {
    fetch("/api/orders", { headers: { authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => setRows(d.orders ?? []));
  }, [token]);

  const totalRevenue = rows.reduce((s, r) => s + r.total, 0);

  return (
    <div style={{ background: theme.colors.bg, color: theme.colors.text, padding: theme.space(6) }}>
      <h1>仪表盘</h1>
      <div style={{ color: theme.colors.textMuted, marginBottom: theme.space(4) }}>
        共 {rows.length} 笔订单 · 总额 ¥{totalRevenue.toFixed(2)}
      </div>
      <OrdersTable rows={rows} />
    </div>
  );
}
