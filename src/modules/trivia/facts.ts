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
  },
  {
    topic: 'Data centres',
    text: 'The IEA expects electricity used by the world’s data centres to roughly double by 2030, led by AI.',
  },
  {
    topic: 'Grid',
    text: 'Virtual power plants link thousands of home batteries, solar roofs and EV chargers so they act like one power station.',
  },
  {
    topic: 'EVs',
    text: 'With vehicle-to-grid, a parked electric car can send power back to the grid at peak times, and be paid for it.',
  },
  {
    topic: 'Grid',
    text: 'Grid digital twins let engineers test a storm, a fault or a new solar farm on a live virtual copy before it happens.',
  },
  {
    topic: 'AI',
    text: 'AI weather models now forecast solar and wind output days ahead, so operators can plan backup power earlier.',
  },
  {
    topic: 'Field work',
    text: 'Drones with AI vision are inspecting power lines, spotting rust, hot joints and trees too close to the line.',
  },
  {
    topic: 'Grid',
    text: 'Self-healing grids find a fault, cut it off and reroute power in seconds, often before anyone calls in.',
  },
  {
    topic: 'Fusion',
    text: 'ITER in France, the world’s largest fusion experiment, is being built to make ten times more energy than it takes in.',
  },
  {
    topic: 'Nuclear',
    text: 'Small modular reactors are built in a factory and shipped in parts, with the first commercial units expected this decade.',
  },
  {
    topic: 'Batteries',
    text: 'Sodium-ion batteries use salt instead of lithium: cheaper, safer in heat, and already in some cars and grid storage.',
  },
  {
    topic: 'Batteries',
    text: 'Solid-state batteries promise faster charging and longer range, with carmakers aiming to bring them to market within a few years.',
  },
  {
    topic: 'Storage',
    text: 'Iron-air batteries “rust” and “unrust” iron to store power for about 100 hours: days of backup, not minutes.',
  },
  {
    topic: 'Solar',
    text: 'Perovskite-on-silicon tandem solar cells have passed 33% efficiency in the lab, well above today’s panels.',
  },
  {
    topic: 'Solar',
    text: 'Floating solar farms on dams and lakes keep panels cooler, so they make more power, and they save land.',
  },
  {
    topic: 'Hydrogen',
    text: 'Green hydrogen, made from water with renewable power, is being tested to fuel steel mills, ships and power plants.',
  },
  {
    topic: 'Space',
    text: 'Caltech beamed power from a satellite down to Earth in 2023, a first step to solar power stations in space.',
  },
  {
    topic: 'Cables',
    text: 'Superconducting cables carry several times more power than copper in the same space, for crowded city centres.',
  },
  {
    topic: 'EVs',
    text: 'Roads that charge electric cars as they drive, through coils under the surface, are being trialled in several countries.',
  },
  {
    topic: 'Energy trading',
    text: 'Peer-to-peer trading lets a home with solar sell its spare power straight to a neighbour, through the grid.',
  },
  {
    topic: 'Robots',
    text: 'Four-legged robots already patrol some substations, reading gauges and checking for heat day and night.',
  },
  {
    topic: 'AI',
    text: 'Agentic AI does not just answer: it plans steps and uses tools, like booking a crew or ordering a spare part.',
  },
  {
    topic: 'AI',
    text: 'AI copilots for field crews can read a fault code, pull up the right manual and talk a technician through the fix.',
  },
  {
    topic: 'Networks',
    text: '6G is expected around 2030, with speeds up to 100 times 5G and networks that can sense the world around them.',
  },
  {
    topic: 'Networks',
    text: 'Edge computing puts small data centres next to substations and towers, so decisions take milliseconds, not seconds.',
  },
  {
    topic: 'Security',
    text: 'As grids go digital, they are protected like banks: zero-trust networks, AI that spots odd traffic, and drills for cyber attacks.',
  },
  {
    topic: 'Tech',
    text: 'Brain-computer interfaces are in human trials, letting people move a cursor or type with their thoughts alone.',
  },
  {
    topic: 'Market outlook',
    text: 'Gartner expects world IT spending to reach about US$6.15 trillion in 2026, up almost 11% on 2025.',
  },
  {
    topic: 'Data centres',
    text: 'Spending on data centre systems is forecast to grow about 32% in 2026, driven by servers built for AI.',
  },
  {
    topic: 'Market outlook',
    text: 'Software is one of the fastest growing IT costs: up about 15% in 2026 to more than US$1.4 trillion.',
  },
  {
    topic: 'Market outlook',
    text: 'IT services are the biggest pool of IT spending, near US$1.9 trillion, as companies pay for help putting AI to work.',
  },
  {
    topic: 'Data sovereignty',
    text: 'More countries want data kept onshore. That means more local data centres, and more load on the grid.',
  },
  {
    topic: 'Risk',
    text: 'Gartner ranks geopolitical energy shocks among the top emerging risks for 2026: wars and sanctions move fuel supply and prices.',
  },
  {
    topic: 'AI',
    text: 'AI has moved from predicting (analytics) to creating (copilots) to acting: agents that plan and carry out the steps of a task.',
  },
  {
    topic: 'AI',
    text: 'Human in the loop: AI suggests, a person approves. Human on the loop: AI acts, a person watches and can step in.',
  },
  {
    topic: 'Security',
    text: 'Defenders now use teams of AI agents that search software for weaknesses, so flaws are fixed before attackers find them.',
  },
  {
    topic: 'Market outlook',
    text: 'Rising memory chip prices are pushing up the cost of laptops and phones, so planning when to refresh devices matters more.',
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
