import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { transcribeAudio } from "@/lib/ai-voice";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit/middleware";
import { getAiWaiterCatalog } from "@/lib/catalog/ai-access";
import { getPublicMenu } from "@/lib/catalog/publishing";
import { readVariants } from "@/lib/catalog/dish-info";
import { getModule, resolveAddons } from "@/lib/modules/resolve";
import { isItemAvailable } from "@/lib/orders/context";
import { readOptionStock } from "@/lib/catalog/option-stock";
import { AI_MODELS } from "@/lib/ai/models";

const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

const MAX_HISTORY_MESSAGES = 10;
const MAX_USER_TEXT_LENGTH = 500;

// Shapes the guest's browser sends (untrusted JSON, read defensively)
type ChatTurn = { role?: string; content?: string };
type CartLine = { id?: string; name_en?: string; name_ar?: string; quantity?: number };

type WaiterAction =
  | { type: "ADD_TO_CART" | "UPDATE_CART"; itemId: string; quantity: number }
  | { type: "REMOVE_FROM_CART"; itemId: string };

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const db = getDb();

  const rateLimit = await checkRateLimit(request, RATE_LIMITS.aiChat);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    // Only catalogs that switched the waiter on and are paid up may spend AI credits
    const catalog = await getAiWaiterCatalog(slug);
    if (!catalog) {
      return NextResponse.json({ error: "Catalog not found" }, { status: 404 });
    }
    if (!catalog.aiWaiterEnabled || !catalog.subscriptionLive) {
      return NextResponse.json({ error: "The AI assistant is not available for this page" }, { status: 403 });
    }

    if (!GOOGLE_API_KEY) {
      return NextResponse.json({ error: "The AI assistant is not configured on this server" }, { status: 503 });
    }

    const formData = await request.formData();
    const message = formData.get("message") as string;
    const audio = formData.get("audio") as Blob | null;
    const rawHistory = formData.get("history") as string;
    const rawCart = formData.get("cart") as string;

    // Only well-formed, short turns reach the AI: a huge made-up history would cost real money on
    // every request (the new message itself is capped below)
    let history: ChatTurn[] = [];
    try {
      const parsed: unknown = JSON.parse(typeof rawHistory === "string" && rawHistory.length <= 64_000 ? rawHistory : "[]");
      history = (Array.isArray(parsed) ? parsed : [])
        .filter((turn): turn is ChatTurn => !!turn && typeof turn === "object" && typeof (turn as ChatTurn).content === "string")
        .slice(-MAX_HISTORY_MESSAGES)
        .map((turn) => ({ ...turn, role: turn.role === "user" ? "user" : "model", content: String(turn.content).slice(0, 600) }) as ChatTurn);
    } catch {
      history = [];
    }

    let currentCart: CartLine[] = [];
    try {
      const parsed: unknown = JSON.parse(typeof rawCart === "string" && rawCart.length <= 16_000 ? rawCart : "[]");
      currentCart = Array.isArray(parsed) ? (parsed.slice(0, 50) as CartLine[]) : [];
    } catch {
      currentCart = [];
    }

    let userText = message;
    if (audio) {
      if (audio.size > 2 * 1024 * 1024) {
        return NextResponse.json({ error: "Audio file too large" }, { status: 400 });
      }
      // Speech to text runs on Groq (lib/ai-voice.ts)
      if (!GROQ_API_KEY) {
        return NextResponse.json({ error: "Voice messages are not configured on this server" }, { status: 503 });
      }
      const audioBuffer = Buffer.from(await audio.arrayBuffer());
      userText = await transcribeAudio(audioBuffer, audio.type);
    }

    if (!userText || userText.length > MAX_USER_TEXT_LENGTH) {
      return NextResponse.json({
        error: userText ? "Message too long" : "No message provided"
      }, { status: 400 });
    }

    const catalogId = catalog.id;
    const businessName = catalog.name;

    const [knowledgeRes, publicMenu] = await Promise.all([
      db.execute({
        sql: "SELECT question, answer FROM catalog_ai_knowledge WHERE catalog_id = ? AND is_active = 1 LIMIT 50",
        args: [catalogId]
      }),
      // The published menu guests see (not the owner's draft)
      getPublicMenu(catalogId),
    ]);

    const knowledgeBase = knowledgeRes.rows.map(r => `Q: ${r.question}\nA: ${r.answer}`).join("\n\n");
    // Sold-out items cannot be ordered, so the waiter never sees them (the same rule as the
    // order: switched off, or no stock left when stock is tracked). Dishes with options list the
    // ones that can be ordered, so the waiter can mention the choice (the guest picks it on the dish).
    const trackStock = resolveAddons(getModule(catalog), catalog.addons).includes("stock");
    const menuItems = publicMenu.items
      .filter((r) => isItemAvailable(r, trackStock))
      .slice(0, 100)
      .map((r) => {
        const optionStock = trackStock ? readOptionStock(r.variant_stock) : null;
        const options = readVariants(r.variants).filter((o) => !optionStock || (optionStock[o.id] ?? 0) > 0);
        const currency = String(r.currency || "USD");
        const optionText = options.length ? `; options: ${options.map((o) => `${o.name_en || o.name_ar} ${o.price} ${currency}`).join(", ")}` : "";
        return `- [ID: ${r.id}] ${r.name_en || r.name_ar} (${r.price} ${currency}${optionText})`;
      })
      .join("\n");
    const cartDisplay = currentCart.map((c) => `- ${c.name_en || c.name_ar} (ID: ${c.id}, Qty: ${c.quantity})`).join("\n") || "Cart is currently empty.";

    const settingsRes = await db.execute({
      sql: "SELECT ai_waiter_name, ai_waiter_persona FROM catalog_settings WHERE catalog_id = ?",
      args: [catalogId]
    });
    const settings = settingsRes.rows[0];
    // The assistant's job follows the module: waiter, barista, shop assistant or receptionist
    const moduleDef = getModule(catalog);
    const role = moduleDef.assistant.title.en;
    const aiName = settings?.ai_waiter_name || role;
    const aiPersona =
      settings?.ai_waiter_persona ||
      `You are a professional, friendly and helpful ${role} at a ${moduleDef.label.en.toLowerCase()}. You help customers with ${moduleDef.assistant.focus}.`;
    const listName = moduleDef.vocab.en.catalog.toUpperCase();

    const systemPrompt = `${aiPersona} Your name is ${aiName}. You work at "${businessName}".

CORE RULES:
1. ONLY answer questions about "${businessName}" using the provided Knowledge Base and ${listName} list.
2. Be concise (2-3 sentences max).

ACTIONS - CART MANAGEMENT:
You can manage the user's cart using these exact tags at the end of your response:

1. ADD NEW ITEM: [ACTION: ADD_TO_CART, ID: item_id, QTY: number]
2. UPDATE QUANTITY: [ACTION: UPDATE_CART, ID: item_id, QTY: number] (Set total quantity for an item already in cart)
3. REMOVE ITEM: [ACTION: REMOVE_FROM_CART, ID: item_id]

RULES FOR ACTIONS:
- STRICT INTENT: ONLY trigger actions if the user explicitly expresses a clear desire to buy, order, or add an item (e.g., "I'll take...", "Order me...", "Add to cart").
- NO AUTO-ADD ON INQUIRY: NEVER trigger ADD_TO_CART if the user is just asking about an item's details, price, or description (e.g., if user asks "What is this one?", DO NOT add it. Just explain it).${moduleDef.schedule === "required" ? "\n- APPOINTMENTS: The customer picks the date and time when they send their request; you can add services, but never promise a time." : ""}
- AMBIGUITY: If you are unsure if the user wants to order, politely ask: "Would you like me to add that to your cart?" instead of triggering the action.
- For UPDATE: If user says "add one more", look at current cart qty and add 1.
- Confirm the change to the user in text before the tag.

CURRENT CART:
${cartDisplay}

KNOWLEDGE BASE:
${knowledgeBase}

${listName} (Use IDs for actions):
${menuItems}

LANGUAGE: Respond only in Arabic or English. If the latest message is in Arabic (including Lebanese dialect or Arabizi), respond in Arabic with full diacritics (Harakat); otherwise respond in English.`;

    const chatMessages = [
      ...history.map((h) => ({
        role: h.role === "user" ? "user" : "model",
        parts: [{ text: h.content }]
      })),
      { role: "user", parts: [{ text: userText }] }
    ];

    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${AI_MODELS.waiter}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GOOGLE_API_KEY },
        body: JSON.stringify({
          contents: chatMessages,
          systemInstruction: { parts: [{ text: systemPrompt }] },
          // Newer models count their thinking against maxOutputTokens; the prompt keeps replies short
          generationConfig: { temperature: 0.4, maxOutputTokens: 1500, topP: 0.8, topK: 40 }
        })
      }
    );

    if (!aiRes.ok) throw new Error("AI Engine Busy");

    const aiData = await aiRes.json();
    let aiResponse = aiData.candidates?.[0]?.content?.parts?.[0]?.text || "I apologize, I missed that. Could you repeat?";

    // Action detection & Cleaning
    const actions: WaiterAction[] = [];

    // Global regex to find all actions
    const allActionsRegex = /\[ACTION:.*?\]/gi;
    const foundActionTags = aiResponse.match(allActionsRegex) || [];

    for (const tag of foundActionTags) {
      const addMatch = tag.match(/ADD_TO_CART.*?ID:.*?([^,\]\s]+).*?QTY:.*?(\d+)/i);
      const updateMatch = tag.match(/UPDATE_CART.*?ID:.*?([^,\]\s]+).*?QTY:.*?(\d+)/i);
      const removeMatch = tag.match(/REMOVE_FROM_CART.*?ID:.*?([^,\]\s]+)/i);

      if (addMatch) {
        actions.push({ type: "ADD_TO_CART", itemId: addMatch[1].trim(), quantity: parseInt(addMatch[2]) || 1 });
      } else if (updateMatch) {
        actions.push({ type: "UPDATE_CART", itemId: updateMatch[1].trim(), quantity: parseInt(updateMatch[2]) || 1 });
      } else if (removeMatch) {
        actions.push({ type: "REMOVE_FROM_CART", itemId: removeMatch[1].trim() });
      }
    }

    aiResponse = aiResponse.replace(/\[ACTION:.*?\]/gi, "").trim();
    const detectedLang = /[\u0600-\u06FF]/.test(aiResponse) ? "ar" : "en";

    return NextResponse.json({
      text: aiResponse,
      userText: userText,
      detectedLang,
      actions // Now returning plural actions
    });

  } catch (error) {
    console.error("AI Waiter Security/Logic Error:", error);
    return NextResponse.json({ error: "Service temporarily unavailable" }, { status: 500 });
  }
}
