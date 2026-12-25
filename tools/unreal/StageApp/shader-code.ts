// Pieces of the stage page's shaders for materials in Unreal, so that nobody has to write them twice.
const WORDS: Record<string, string> = { vec3: 'float3', mix: 'lerp', fract: 'frac' };

/** From the page's shader language to Unreal's. Only for a line of sums without functions, loops and textures. */
export const unrealCode = (code: string) => code.replace(/\b(?:vec3|mix|fract)\b/g, word => WORDS[word]).replace(/(?<![\w.])(\d*\.\d+|\d+\.)(?![\w.])/g, '$1f'); // numbers of one kind
