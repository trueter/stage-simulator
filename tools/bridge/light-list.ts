// The lights of a stage, straight from its code, so that the bridge never works with an old list.
import { buildStage, layout } from '@stage/core';
import { findStage } from '@tools/events';

export interface ListedLight { id: string; universe: number; address: number; channels: number; position?: number[]; pixels?: number[][] }

export async function lightList(event?: string, stage?: string) {
  const found = await findStage(event, stage);
  const built = buildStage(found.placement.stage);
  return { name: `${found.event.id} / ${found.placement.stage.id}`, event: found.event.id, stage: found.placement.stage.id, built, patch: JSON.parse(layout(built)) as { fixtures: ListedLight[] } };
}
