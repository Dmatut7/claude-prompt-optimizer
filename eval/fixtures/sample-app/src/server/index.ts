/**
 * Express 应用入口。
 */
import express from "express";
import { ordersRouter } from "./orders/orders.controller.ts";
import { login } from "./auth/login.ts";

const app = express();
app.use(express.json());

app.post("/api/login", (req, res) => {
  const { email, password } = req.body ?? {};
  const result = login(email, password);
  if (!result.ok) {
    res.status(401).json({ error: result.error });
    return;
  }
  res.json({ token: result.session!.token });
});

app.use(ordersRouter);

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`acme-orders listening on :${PORT}`));
