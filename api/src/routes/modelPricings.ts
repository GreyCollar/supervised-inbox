import Joi from "joi";
import express from "express";
import modelPricing from "../functions/modelPricing";

const router = express.Router();

router.get("/", async (_req, res) => {
  return res.status(200).json(await modelPricing.list());
});

router.post("/", async (req, res) => {
  const { provider, model, inputPricePerMillion, outputPricePerMillion } =
    Joi.attempt(
      req.body,
      Joi.object({
        provider: Joi.string().trim().required(),
        model: Joi.string().trim().required(),
        inputPricePerMillion: Joi.number().min(0).required(),
        outputPricePerMillion: Joi.number().min(0).required(),
      })
    );

  const { pricing, created } = await modelPricing.upsert({
    provider,
    model,
    inputPricePerMillion,
    outputPricePerMillion,
  });

  return res.status(created ? 201 : 200).json(pricing);
});

export default router;
