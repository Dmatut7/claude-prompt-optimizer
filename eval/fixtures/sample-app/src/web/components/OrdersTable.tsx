import React from "react";
import { theme } from "../theme/theme.ts";

export interface OrderRow {
  id: string;
  status: string;
  total: number;
  itemCount: number;
  createdAt: number;
}

/**
 * 订单表格。只负责展示 —— 没有导出按钮,也没有排序/筛选。
 */
export function OrdersTable({ rows }: { rows: OrderRow[] }) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", color: theme.colors.text }}>
      <thead>
        <tr style={{ borderBottom: `1px solid ${theme.colors.border}` }}>
          <th style={{ textAlign: "left", padding: theme.space(2) }}>订单号</th>
          <th style={{ textAlign: "left", padding: theme.space(2) }}>状态</th>
          <th style={{ textAlign: "right", padding: theme.space(2) }}>金额</th>
          <th style={{ textAlign: "right", padding: theme.space(2) }}>件数</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} style={{ borderBottom: `1px solid ${theme.colors.border}` }}>
            <td style={{ padding: theme.space(2) }}>{r.id}</td>
            <td style={{ padding: theme.space(2) }}>{r.status}</td>
            <td style={{ padding: theme.space(2), textAlign: "right" }}>¥{r.total.toFixed(2)}</td>
            <td style={{ padding: theme.space(2), textAlign: "right" }}>{r.itemCount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
