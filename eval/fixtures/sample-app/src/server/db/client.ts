/**
 * 极简内存版 DB —— 仅供 fixture 演示,真实项目里换成真正的数据库驱动。
 */

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: number;
}

export interface Order {
  id: string;
  userId: string;
  status: "pending" | "paid" | "shipped" | "cancelled";
  total: number;
  createdAt: number;
}

export interface OrderItem {
  id: string;
  orderId: string;
  sku: string;
  name: string;
  qty: number;
  price: number;
}

const users: User[] = [];
const orders: Order[] = [];
const orderItems: OrderItem[] = [];

export const db = {
  users: {
    findByEmail(email: string): User | undefined {
      return users.find((u) => u.email === email);
    },
    findById(id: string): User | undefined {
      return users.find((u) => u.id === id);
    },
    insert(u: User): User {
      users.push(u);
      return u;
    },
  },
  orders: {
    listByUser(userId: string): Order[] {
      return orders.filter((o) => o.userId === userId);
    },
    findById(id: string): Order | undefined {
      return orders.find((o) => o.id === id);
    },
  },
  orderItems: {
    listByOrder(orderId: string): OrderItem[] {
      return orderItems.filter((i) => i.orderId === orderId);
    },
  },
};
