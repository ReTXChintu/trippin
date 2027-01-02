import { Router, type Request, type Response } from "express";
import { sendError, sendResult } from "@/lib/response";
import { authMiddleware } from "@/middleware/auth.middleware";
import { answerOffer, ask, clearChat, getChat } from "@/modules/assistant/assistant.service";

/** Ask Trippin. Not under /trips/:id: people who can only look at a trip may ask about it too, and
 * it also answers outside a trip. */
const router = Router();
router.use(authMiddleware);

const trip = (req: Request) => (typeof req.query.tripId === "string" ? req.query.tripId : undefined);
const send = (res: Response, r: { success: true; data: unknown } | { success: false; error: string; status?: number }) => (!r.success && r.status ? sendError(res, r.error, r.status) : sendResult(res, r));

router.get("/", async (req, res) => send(res, await getChat(req.user!.sub, trip(req))));
router.delete("/", async (req, res) => send(res, await clearChat(req.user!.sub, trip(req))));
router.post("/", async (req, res) => send(res, await ask(req.user!.sub, req.body)));
router.post("/offer", async (req, res) => send(res, await answerOffer(req.user!.sub, req.body)));

export default router;
