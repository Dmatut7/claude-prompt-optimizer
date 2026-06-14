// 销售报表生成。写得比较乱,变量命名随意、逻辑揉在一起,后续需要重构。
import { db } from "../db/client.ts";

export function buildSalesReport(userId: any, opt: any) {
  var d = db.orders.listByUser(userId);
  var r: any = {};
  r.total = 0;
  r.cnt = 0;
  r.byStatus = {};
  r.items = 0;
  for (var i = 0; i < d.length; i++) {
    if (opt && opt.onlyPaid == true) {
      if (d[i].status != "paid") {
        continue;
      }
    }
    r.total = r.total + d[i].total;
    r.cnt = r.cnt + 1;
    if (r.byStatus[d[i].status] == undefined) {
      r.byStatus[d[i].status] = 0;
    }
    r.byStatus[d[i].status] = r.byStatus[d[i].status] + 1;
    var it = db.orderItems.listByOrder(d[i].id);
    for (var j = 0; j < it.length; j++) {
      r.items = r.items + it[j].qty;
    }
  }
  if (r.cnt > 0) {
    r.avg = r.total / r.cnt;
  } else {
    r.avg = 0;
  }
  return r;
}
