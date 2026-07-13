/**
 * Voxology take-home — voice agent entrypoint.
 *
 * This skeleton is a *working* pipeline so you never have to fight plumbing:
 * run `npm run agent:dev` (with the backend up and your keys in .env.local),
 * open the LiveKit Agents Playground, and you can already talk to it.
 *
 * What it does today: greets the caller, answers one question via one example
 * tool. Everything else — the conversation design, the scheduling tools, the
 * state handling, the failure recovery, the logging — is yours to build.
 * Restructure this file (or split it into modules) however you see fit.
 *
 * Pipeline: caller audio → Silero VAD (turn detection) → Deepgram STT
 * → LLM (via LiveKit Inference) → ElevenLabs TTS → caller.
 */
import {
  type JobContext,
  type JobProcess,
  ServerOptions,
  cli,
  defineAgent,
  inference,
  llm,
  voice,
} from '@livekit/agents';
import * as deepgram from '@livekit/agents-plugin-deepgram';
import * as elevenlabs from '@livekit/agents-plugin-elevenlabs';
import * as silero from '@livekit/agents-plugin-silero';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: ['.env.local', '.env'], quiet: true });

const SCHEDULING_API_URL = process.env.SCHEDULING_API_URL ?? 'http://localhost:8787';

/**
 * Example tool, wired end-to-end so you can see the full pattern: description
 * the model plans against → HTTP call with a timeout → result the model can
 * phrase naturally → failure mapped to something calm and speakable.
 *
 * Your scheduling tools (verify patient, list availability, book) should
 * follow the same philosophy. Parameterized tools take a Zod schema, e.g.:
 *
 *   import { z } from 'zod';
 *
 *   const verifyPatient = llm.tool({
 *     description: 'Look up a patient by full name and date of birth.',
 *     parameters: z.object({
 *       fullName: z.string().describe('e.g. "John Smith"'),
 *       dateOfBirth: z.string().describe('YYYY-MM-DD — normalize spoken dates first'),
 *     }),
 *     execute: async ({ fullName, dateOfBirth }) => {
 *       // ...
 *     },
 *   });
 */
const listAppointmentTypes = llm.tool({
  description:
    'List the appointment types the clinic offers. Use this when the caller asks what kinds of appointments are available.',
  execute: async () => {
    try {
      const res = await fetch(`${SCHEDULING_API_URL}/appointment-types`, {
        signal: AbortSignal.timeout(3_000),
      });
      if (!res.ok) throw new Error(`scheduling API responded ${res.status}`);
      return (await res.json()) as unknown;
    } catch (error) {
      console.error(
        JSON.stringify({
          ts: new Date().toISOString(),
          src: 'agent',
          level: 'error',
          tool: 'listAppointmentTypes',
          msg: error instanceof Error ? error.message : String(error),
        }),
      );
      // Tools must never surface stack traces into the conversation. Tell the
      // model what happened in terms it can relay gracefully.
      return {
        error:
          'The scheduling system is unreachable right now. Apologize briefly and suggest calling back in a few minutes.',
      };
    }
  },
});

export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    // Loaded once per worker process, shared across calls.
    proc.userData.vad = await silero.VAD.load();
  },

  entry: async (ctx: JobContext) => {
    const agent = voice.Agent.create({
      // STARTER PROMPT — the conversation design is yours. Replace or extend
      // this to implement the full call flow in the README: identify the
      // caller, learn what they need, offer real availability, confirm, book,
      // and recover gracefully when the scheduling API says no.
      instructions: `You are the friendly front-desk voice assistant for Northwind Clinic, a
medical clinic in Chicago, open Monday through Friday, 8 AM to 5 PM Central.

You are on a live phone call. Keep replies short and natural: plain spoken
sentences, no markdown, no bullet points, no emoji. Never read out raw ids,
ISO timestamps, or JSON — say dates and times the way a person would.

Only discuss clinic matters: appointments and clinic information. Politely
steer anything else back to scheduling. Never invent availability or medical
advice.`,
      tools: {
        listAppointmentTypes,
        // TODO(candidate): verifyPatient, registerPatient, listAvailability,
        // bookAppointment, ... — see docs/API.md for the contract.
      },
    });

    const session = new voice.AgentSession({
      vad: ctx.proc.userData.vad as silero.VAD,
      // Direct vendor integration with your own key (DEEPGRAM_API_KEY).
      // Worth knowing about: `endpointing`, `smartFormat`, `keyterm` — how the
      // transcriber is tuned shapes everything downstream.
      stt: new deepgram.STT({ model: 'nova-3', language: 'en' }),
      // LLM runs through LiveKit Inference (no extra account; billed to your
      // LiveKit free credits). Swap for any provider/plugin if you prefer —
      // we evaluate orchestration, not model choice.
      llm: new inference.LLM({ model: 'openai/gpt-4.1-mini' }),
      // Direct vendor integration with your own key (ELEVEN_API_KEY).
      // `eleven_flash_v2_5` costs roughly half the credits of the default
      // model — relevant on the free tier. Set `voiceId` to change voices.
      tts: new elevenlabs.TTS({ model: 'eleven_flash_v2_5' }),
    });

    // Useful for the observability/latency bonus: per-turn metrics events.
    // session.on(voice.AgentSessionEventTypes.MetricsCollected, (ev) => { ... });

    await session.start({ agent, room: ctx.room });
    await ctx.connect();

    // A fixed opener is deterministic, instant, and free of LLM latency.
    // `session.generateReply({ instructions: ... })` is the dynamic
    // alternative — choosing between them per moment is voice UX design.
    session.say(
      'Thank you for calling Northwind Clinic. This call may be recorded. How can I help you today?',
    );
  },
});

// No `agentName` here on purpose: automatic dispatch, so the agent joins any
// room created in your LiveKit project (which is how the Playground connects).
cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url) }));
