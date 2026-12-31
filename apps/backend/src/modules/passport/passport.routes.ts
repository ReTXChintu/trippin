import { Router } from "express";
import { z } from "zod";
import { sendOk } from "@/lib/response";
import { authMiddleware } from "@/middleware/auth.middleware";
import { getPassport } from "@/modules/passport/passport.service";

const router = Router();

router.use(authMiddleware);
/** GET /passport?today=yyyy-mm-dd: everything ticked off on the person's trips, as stamps. */
router.get("/", async (req, res) => {
  const today = z.iso.date().safeParse(req.query.today);
  return sendOk(res, { passport: await getPassport(req.user!.sub, today.success ? today.data : undefined) });
});

export default router;
