import { studyAnswerRequestSchema } from "@english-learning/shared";
import { Hono } from "hono";
import { jsonValidator } from "../../lib/validate";
import { type AuthEnv, withUser } from "../../middlewares/auth.middleware";
import { aiRateLimit } from "../../middlewares/rate-limit";
import {
  answerStudyExercise,
  generateStudyExercise,
  getStudyQueue,
} from "./study.service";

export const routes = new Hono<AuthEnv>();

/** GET /api/study/queue — due items capped by the daily review limit. */
routes.get("/study/queue", withUser, async (c) => {
  return c.json(await getStudyQueue(c.var.user.id));
});

/** POST /api/study/:itemId/exercise — reuse/generate one exercise for an item. */
routes.post("/study/:itemId/exercise", aiRateLimit(), withUser, async (c) => {
  const refresh = c.req.query("refresh") === "1";
  const exercise = await generateStudyExercise(
    c.var.user.id,
    c.req.param("itemId"),
    { refresh },
  );
  return c.json(exercise);
});

/** POST /api/study/exercises/:exerciseId/answer — deterministic grading + SRS. */
routes.post(
  "/study/exercises/:exerciseId/answer",
  jsonValidator(studyAnswerRequestSchema),
  withUser,
  async (c) => {
    const { answer } = c.req.valid("json");
    const result = await answerStudyExercise(
      c.var.user.id,
      c.req.param("exerciseId"),
      answer,
    );
    return c.json(result);
  },
);
