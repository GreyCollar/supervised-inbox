import ModelPricing from "../models/ModelPricing";

async function list() {
  return ModelPricing.findAll({
    order: [
      ["provider", "ASC"],
      ["model", "ASC"],
    ],
  });
}

async function upsert({
  provider,
  model,
  inputPricePerMillion,
  outputPricePerMillion,
}: {
  provider: string;
  model: string;
  inputPricePerMillion: number;
  outputPricePerMillion: number;
}) {
  const existing = await ModelPricing.findOne({ where: { provider, model } });

  if (existing) {
    await existing.update({ inputPricePerMillion, outputPricePerMillion });
    return { pricing: existing, created: false };
  }

  const pricing = await ModelPricing.create({
    provider,
    model,
    inputPricePerMillion,
    outputPricePerMillion,
  });
  return { pricing, created: true };
}

export default { list, upsert };
