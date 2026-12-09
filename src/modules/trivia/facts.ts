/**
 * "Did you know?" on Home: short, forward-looking facts about power and
 * technology. One shows at a time and it changes every few minutes, picked
 * by the clock (not Math.random), so the server and the phone agree and the
 * page stays the same on a refresh within the same few minutes.
 *
 * Keep each one short, about the future, and safe to say on stage: say
 * "expected", "aims" or "being tested" where it is not done yet.
 */
export type Fact = {
  topic: string;
  text: string;
  /** Optional photo, a file under public/, e.g. "/trivia/robots.webp". */
  image?: string;
};

export const FACTS: Fact[] = [
  {
    topic: 'Malaysia',
    text: 'Malaysia’s Energy Transition Roadmap aims for 70% of installed power capacity to be renewable by 2050.',
    image: '/trivia/malaysia-renewables.webp',
  },
  {
    topic: 'Data centres',
    text: 'The IEA expects electricity used by the world’s data centres to roughly double by 2030, led by AI.',
    image: '/trivia/data-centre-racks.webp',
  },
  {
    topic: 'Grid',
    text: 'Virtual power plants link thousands of home batteries, solar roofs and EV chargers so they act like one power station.',
    image: '/trivia/virtual-power-plant.webp',
  },
  {
    topic: 'EVs',
    text: 'With vehicle-to-grid, a parked electric car can send power back to the grid at peak times, and be paid for it.',
    image: '/trivia/ev-charging.webp',
  },
  {
    topic: 'Grid',
    text: 'Grid digital twins let engineers test a storm, a fault or a new solar farm on a live virtual copy before it happens.',
    image: '/trivia/digital-twin.webp',
  },
  {
    topic: 'AI',
    text: 'AI weather models now forecast solar and wind output days ahead, so operators can plan backup power earlier.',
    image: '/trivia/ai-weather.webp',
  },
  {
    topic: 'Field work',
    text: 'Drones with AI vision are inspecting power lines, spotting rust, hot joints and trees too close to the line.',
    image: '/trivia/drone-inspection.webp',
  },
  {
    topic: 'Grid',
    text: 'Self-healing grids find a fault, cut it off and reroute power in seconds, often before anyone calls in.',
    image: '/trivia/self-healing-grid.webp',
  },
  {
    topic: 'Fusion',
    text: 'ITER in France, the world’s largest fusion experiment, is being built to make ten times more energy than it takes in.',
    image: '/trivia/fusion-plasma.webp',
  },
  {
    topic: 'Nuclear',
    text: 'Small modular reactors are built in a factory and shipped in parts, with the first commercial units expected this decade.',
    image: '/trivia/small-reactor.webp',
  },
  {
    topic: 'Batteries',
    text: 'Sodium-ion batteries use salt instead of lithium: cheaper, safer in heat, and already in some cars and grid storage.',
    image: '/trivia/sodium-ion.webp',
  },
  {
    topic: 'Batteries',
    text: 'Solid-state batteries promise faster charging and longer range, with carmakers aiming to bring them to market within a few years.',
    image: '/trivia/solid-state-battery.webp',
  },
  {
    topic: 'Storage',
    text: 'Iron-air batteries “rust” and “unrust” iron to store power for about 100 hours: days of backup, not minutes.',
    image: '/trivia/iron-air.webp',
  },
  {
    topic: 'Solar',
    text: 'Perovskite-on-silicon tandem solar cells have passed 33% efficiency in the lab, well above today’s panels.',
    image: '/trivia/perovskite-solar.webp',
  },
  {
    topic: 'Solar',
    text: 'Floating solar farms on dams and lakes keep panels cooler, so they make more power, and they save land.',
    image: '/trivia/floating-solar.webp',
  },
  {
    topic: 'Hydrogen',
    text: 'Green hydrogen, made from water with renewable power, is being tested to fuel steel mills, ships and power plants.',
    image: '/trivia/green-hydrogen.webp',
  },
  {
    topic: 'Space',
    text: 'Caltech beamed power from a satellite down to Earth in 2023, a first step to solar power stations in space.',
    image: '/trivia/space-solar.webp',
  },
  {
    topic: 'Cables',
    text: 'Superconducting cables carry several times more power than copper in the same space, for crowded city centres.',
    image: '/trivia/superconducting-cable.webp',
  },
  {
    topic: 'EVs',
    text: 'Roads that charge electric cars as they drive, through coils under the surface, are being trialled in several countries.',
    image: '/trivia/charging-road.webp',
  },
  {
    topic: 'Energy trading',
    text: 'Peer-to-peer trading lets a home with solar sell its spare power straight to a neighbour, through the grid.',
    image: '/trivia/p2p-trading.webp',
  },
  {
    topic: 'Robots',
    text: 'Four-legged robots already patrol some substations, reading gauges and checking for heat day and night.',
    image: '/trivia/substation-robot.webp',
  },
  {
    topic: 'AI',
    text: 'Agentic AI does not just answer: it plans steps and uses tools, like booking a crew or ordering a spare part.',
    image: '/trivia/agentic-ai.webp',
  },
  {
    topic: 'AI',
    text: 'AI copilots for field crews can read a fault code, pull up the right manual and talk a technician through the fix.',
    image: '/trivia/field-copilot.webp',
  },
  {
    topic: 'Networks',
    text: '6G is expected around 2030, with speeds up to 100 times 5G and networks that can sense the world around them.',
    image: '/trivia/6g-tower.webp',
  },
  {
    topic: 'Networks',
    text: 'Edge computing puts small data centres next to substations and towers, so decisions take milliseconds, not seconds.',
    image: '/trivia/edge-computing.webp',
  },
  {
    topic: 'Security',
    text: 'As grids go digital, they are protected like banks: zero-trust networks, AI that spots odd traffic, and drills for cyber attacks.',
    image: '/trivia/grid-security.webp',
  },
  {
    topic: 'Tech',
    text: 'Brain-computer interfaces are in human trials, letting people move a cursor or type with their thoughts alone.',
    image: '/trivia/brain-computer.webp',
  },
  {
    topic: 'Market outlook',
    text: 'World IT spending is forecast at US$6.15 trillion in 2026, up 10.8%.',
    image: '/trivia/it-spending.webp',
  },
  {
    topic: 'Data centres',
    text: 'Data centre spending grows 31.7% in 2026 to about US$653 billion, led by AI servers.',
    image: '/trivia/data-centre-spend.webp',
  },
  {
    topic: 'Market outlook',
    text: 'Software spending tops US$1.4 trillion in 2026, up 14.7%.',
    image: '/trivia/software-spend.webp',
  },
  {
    topic: 'Market outlook',
    text: 'IT services stay the biggest IT spend: about US$1.87 trillion in 2026, up 8.7%.',
    image: '/trivia/it-services.webp',
  },
  {
    topic: 'Data sovereignty',
    text: 'At least half of countries may require data kept onshore by 2030: more data centres, more grid load.',
    image: '/trivia/data-sovereignty.webp',
  },
  {
    topic: 'Risk',
    text: 'Geopolitical energy shocks are Gartner’s No. 2 emerging risk for 2026.',
    image: '/trivia/energy-risk.webp',
  },
  {
    topic: 'AI',
    text: 'AI has moved from predicting (analytics) to creating (copilots) to acting: agents that plan and carry out the steps of a task.',
    image: '/trivia/ai-stages.webp',
  },
  {
    topic: 'AI',
    text: 'Human in the loop: AI suggests, a person approves. Human on the loop: AI acts, a person watches and can step in.',
    image: '/trivia/human-in-loop.webp',
  },
  {
    topic: 'Security',
    text: 'Defenders now use teams of AI agents that search software for weaknesses, so flaws are fixed before attackers find them.',
    image: '/trivia/ai-defenders.webp',
  },
  {
    topic: 'Market outlook',
    text: 'Dearer memory chips slow device growth to 6.1% in 2026 and push up laptop and phone prices.',
    image: '/trivia/memory-chips.webp',
  },
  {
    topic: 'AI',
    text: 'Gartner forecasts world AI spending of about US$2.59 trillion in 2026, up 47%, most of it on servers, chips and data centres.',
    image: '/trivia/ai-spending.webp',
  },
  {
    topic: 'Malaysia',
    text: 'Malaysia’s data centre capacity is set to more than double to about 2,055 MW by the end of 2026 (JLL).',
    image: '/trivia/malaysia-data-centres.webp',
  },
  {
    topic: 'Malaysia',
    text: 'Data centres in Peninsular Malaysia could need 8,391 MW of power by 2030, more than half of it in Johor (PETRA).',
    image: '/trivia/dc-power-2030.webp',
  },
  {
    topic: 'Malaysia',
    text: 'By August 2026, 45 data centres were running in Peninsular Malaysia, with 6,041 MW of supply capacity from TNB.',
    image: '/trivia/tnb-supply.webp',
  },
  {
    topic: 'Security',
    text: '41% of organisations have been hit by deepfake voice attacks (Gartner, 2026).',
    image: '/trivia/deepfake.webp',
  },
  {
    topic: 'Security',
    text: 'Malaysia’s Cyber Security Act 2024 (Act 854) is now in force to strengthen national cyber resilience.',
    image: '/trivia/cyber-act.webp',
  },
  {
    topic: 'AI',
    text: 'About half of firms now set “AI-free” assessments, as GenAI can weaken critical thinking.',
    image: '/trivia/devices.webp',
  },
  {
    topic: 'AI',
    text: 'Claude Mythos found a 27-year-old flaw in OpenBSD, so Anthropic held back a public release.',
    image: '/trivia/mythos.webp',
  },
  {
    topic: 'Security',
    text: 'Microsoft’s MDASH uses 100+ AI agents to find software flaws: 16 new Windows bugs so far.',
    image: '/trivia/mdash.webp',
  },
  {
    topic: 'Security',
    text: 'Project Glasswing offers up to US$100 million in AI credits for defensive security work.',
    image: '/trivia/glasswing.webp',
  },
  {
    topic: 'Malaysia',
    text: 'Data centres could use 29 to 60 TWh of electricity a year in Malaysia by 2030.',
    image: '/trivia/dc-twh.webp',
  },
  {
    topic: 'Regulation',
    text: 'GDPR fines can reach €20 million or 4% of global revenue, whichever is higher.',
    image: '/trivia/gdpr.webp',
  },
];

/** How long one fact stays before the next, in minutes. */
export const FACT_MINUTES = 5;

/** The fact for a moment, from its date and minutes. */
export function factFor(date: string, minutes: number): Fact {
  const day = Number(date.replaceAll('-', '')) || 0;
  const slot = day * 1440 + minutes;
  return FACTS[Math.floor(slot / FACT_MINUTES) % FACTS.length]!;
}

/** Where the secretariat's own list is saved. Empty: the list above is used. */
export const FACTS_KEY = 'trivia:facts';
export const MAX_FACTS = 80;
export const MAX_FACT_TEXT = 220;
export const MAX_FACT_TOPIC = 30;

/** Where a photo the secretariat uploaded for a fact is kept, one setting each. */
export const FACT_PHOTO_PREFIX = 'trivia.photo.';
export const factPhotoUrl = (id: string) => `/api/trivia/photo/${id}`;

/**
 * A photo path the page will show: one of ours under /trivia/, or one the
 * secretariat uploaded; nothing else.
 */
export function safeFactImage(value: unknown): string | undefined {
  return typeof value === 'string' &&
    (/^\/trivia\/[a-z0-9-]+\.(webp|jpg|png)$/.test(value) ||
      /^\/api\/trivia\/photo\/[A-Za-z0-9_-]{4,40}$/.test(value))
    ? value
    : undefined;
}

/** The saved list, cleaned; null when nothing usable is saved (use FACTS). */
export function parseFacts(stored: string | null): Fact[] | null {
  if (!stored) return null;
  try {
    const raw: unknown = JSON.parse(stored);
    if (!Array.isArray(raw)) return null;
    const list = raw
      .map((f): Fact | null => {
        if (!f || typeof f !== 'object') return null;
        const o = f as Record<string, unknown>;
        const text = typeof o.text === 'string' ? o.text.trim().slice(0, MAX_FACT_TEXT) : '';
        if (!text) return null;
        const topic =
          (typeof o.topic === 'string' ? o.topic.trim().slice(0, MAX_FACT_TOPIC) : '') ||
          'Did you know';
        const image = safeFactImage(o.image);
        return image ? { topic, text, image } : { topic, text };
      })
      .filter((f): f is Fact => f !== null)
      .slice(0, MAX_FACTS);
    return list.length > 0 ? list : null;
  } catch {
    return null;
  }
}

/** The fact for a moment from a given list (the saved one, or the built-in one). */
export function factFrom(list: Fact[], date: string, minutes: number): Fact {
  const day = Number(date.replaceAll('-', '')) || 0;
  const slot = day * 1440 + minutes;
  return list[Math.floor(slot / FACT_MINUTES) % list.length]!;
}

/** The photos the secretariat can pick for a fact: every one the built-in list uses. */
export const FACT_PHOTOS: string[] = [
  ...new Set(FACTS.map((f) => f.image).filter((x): x is string => Boolean(x))),
].sort();
