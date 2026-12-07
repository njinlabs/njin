# Events

A type-safe event bus for fan-out notifications (e.g. "an order was paid") — different from model hooks (`beforeCreate`/`afterCreate`/...): hooks are scoped to one model and can abort the operation by throwing, while events are fire-and-forget — a listener that throws is logged but never stops other listeners or the dispatching code.

`makeEvent()` has no name — dispatch and listen are correlated by sharing the same instance (not a string key), so always define one event in one canonical file and import it wherever needed:

```ts
// src/events/order_paid.ts
import { makeEvent } from "@njinlabs/njin";

const orderPaid = makeEvent<{ orderId: string; total: number }>();

export default orderPaid;
```

```ts
// src/events/listeners/send_receipt.ts
import orderPaid from "../order_paid";

orderPaid.listen(async (payload) => {
  // errors here are caught and logged, never bubble back to the dispatcher
});
```

Register the listener file in `config.ts` so it's imported (and its `.listen()` call runs) at boot:

```ts
// config.ts
export default defineConfig({
  events: [() => import("./src/events/listeners/send_receipt")],
});
```

Dispatch from anywhere, e.g. composing with a model's `afterCreate` hook:

```ts
import { afterCreate } from "@njinlabs/njin";
import orderPaid from "../events/order_paid";

afterCreate(order, (record) => {
  orderPaid.dispatch({ orderId: record.id, total: record.total });
});
```
