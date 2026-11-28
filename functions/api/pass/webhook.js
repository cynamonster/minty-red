// Cloudflare Pages Function: POST /api/pass/webhook
// Stripe Webhook Listener for real-time subscription lifecycle updates

export async function onRequestPost(context) {
  try {
    const { request, env } = context;
    const bodyText = await request.text();
    const event = JSON.parse(bodyText);

    const kv = env.PASS_STORE;

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data?.object;
        const email = (session?.customer_details?.email || session?.customer_email || '').toLowerCase();
        if (email && kv) {
          const plan = session?.metadata?.arcade_plan || 'annual';
          await kv.put(
            `pass:${email}`,
            JSON.stringify({
              active: true,
              tier: plan,
              customerId: session.customer,
              subscriptionId: session.subscription,
              updatedAt: Date.now(),
            })
          );
          if (session.subscription) {
            await kv.put(
              `sub:${session.subscription}`,
              JSON.stringify({
                active: true,
                status: 'active',
                email,
                customerId: session.customer,
                tier: plan,
                updatedAt: Date.now(),
              })
            );
          }
        }
        break;
      }

      case 'customer.subscription.updated': {
        const sub = event.data?.object;
        const status = sub?.status; // 'active', 'past_due', 'canceled'
        if (kv && sub?.id) {
          const active = status === 'active' || status === 'trialing';
          let email = sub.metadata?.email;
          const existingRaw = await kv.get(`sub:${sub.id}`);
          if (existingRaw) {
            try {
              const existing = JSON.parse(existingRaw);
              if (!email && existing.email) email = existing.email;
            } catch {}
          }

          await kv.put(
            `sub:${sub.id}`,
            JSON.stringify({ active, status, email, customerId: sub.customer, updatedAt: Date.now() })
          );

          if (email) {
            const passRaw = await kv.get(`pass:${email.toLowerCase()}`);
            if (passRaw) {
              const passData = JSON.parse(passRaw);
              passData.active = active;
              passData.status = status;
              passData.updatedAt = Date.now();
              await kv.put(`pass:${email.toLowerCase()}`, JSON.stringify(passData));
            }
          }
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data?.object;
        if (kv && sub?.id) {
          let email = sub.metadata?.email;
          const existingRaw = await kv.get(`sub:${sub.id}`);
          if (existingRaw) {
            try {
              const existing = JSON.parse(existingRaw);
              if (!email && existing.email) email = existing.email;
            } catch {}
          }

          if (email) {
            await kv.delete(`pass:${email.toLowerCase()}`);
          }
          await kv.delete(`sub:${sub.id}`);
        }
        break;
      }
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400 });
  }
}
