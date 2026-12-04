// All balance numbers in one place. Distances are in cells; one cell is CELL_M meters.
import type { CityRecipe, Stand } from "./cities/recipe";
import { CATALOGUE } from "./realcity/catalogue";
import { REAL_DATA } from "./realcity/data";
import { REAL_CITY_MAPS } from "./realcities";
import { CAMPAIGN_RECIPES } from "./cities/campaign";
export let CELL_M = 2;
export let MAP_W = 480; // cells (960 m)
export let MAP_H = 360; // cells (720 m)
export let REAL_MAP_W = 560; // real-world OSM city width in cells (1,120 m)
export let REAL_MAP_H = 420; // real-world OSM city height in cells (840 m)
export let TICK_HZ = 20;
export const DT = 1 / TICK_HZ;

// Highway & Mass Transit mechanics
export let HIGHWAY_SPEED_MUL = 1.25; // +25% movement speed along Interstate / Expressway corridors
export let RAIL_SPEED_MUL = 1.12;    // +12% movement speed along graded Mass Transit rail beds
export let TRAIN_EVERY_S = 35;       // Mass Transit evacuation train interval during battle
export let TRAIN_FIRST_S = 18;       // First transit train arrival
export let TRAIN_SPEED = 24;         // cells/s (48 m/s commuter/metro consist)
export let TRAIN_CRUSH_DMG = 2500;   // lethal impact damage to infected on the tracks
export let TRAIN_BOARD_RADIUS = 9;   // 18 m civilian boarding radius around stations/tracks
export let TRAIN_CAPACITY = 60;      // people carried out per train run (x crowd size)
export let TRAIN_BONUS_PER_CIV = 24_000; // dollars per passenger, same as an Evac Point lift

export let CIVILIANS = 15000;
export let OUTBREAK_SITES = 4;
export let INFECTED_PER_SITE = 12;
export let OUTBREAK_MIN_ZONE_DIST = 10; // minimum distance in cells from a safe zone for initial outbreak sites
// Battle flow (0.21): 20 s warning, hidden one-time outbreak outside the safe zones, then storyteller hordes walking
// in from outside along real entry routes, ramping with time and how empty the city is.
export let WARNING_S = 20; // seconds of warning before the first cases turn (was 45; the game is a horde/tower defense, not an evacuation sim)
export let WAVE_BASE = 150;
export let WAVE_WARN_S = 10; // the entry route is shown this long before a horde arrives
export let WAVE_MARCH_S = 6; // a horde walks in over this many seconds (a column, not a pop-in)
export let HORDE_SIZE_POW = 1.5; // exponent on (1 + heat) for horde size growth
export let HORDE_SIZE_JITTER = 0.25; // uniform +/- jitter on each horde size roll
export let HORDE_BIG_CHANCE = 0.1; // chance a horde is a "big one"
export let HORDE_BIG_MUL = 2; // size multiplier for a "big one" horde
export let HORDE_ROUTE_HEAT = 2; // +1 simultaneous entry route per this much heat (max 4)

export type Difficulty = "easy" | "medium" | "hard" | "insane";
export const DIFFICULTY_IDS: Difficulty[] = ["easy", "medium", "hard", "insane"];
export interface DifficultyDef {
  name: string;
  gapMin: number;
  gapMax: number;
  gapFloor: number;
  sizeMul: number;
  rampPerMin: number;
  emptyHeat: number;
  gapHeat: number;
  toughMul: number;
  sitesMul: number;
  xpMul: number;
  spreadMin: number; spreadMax: number; spreadS: number; // 0.24: extra outbreaks rolled after the first cases, inside spreadS seconds
  runnerPct: number; // 0.30: share of infected that sprint (the rest shamble)
  // 0.48: difficulty reaches the wallet (playtest feedback: Hard/Insane were won by pausing and spamming one unit)
  budgetMul: number; // starting budget
  incomeMul: number; // all battle income: aid per sheltered person, kill bounty, evac pay, train bonus
  priceStep: number; // each standing unit of a kind (and each Paratroopers charge bought) adds this share to the next one's price
  supportMul: number; // 0.49 (design ruling): each standing support building of a kind multiplies the next one's price by this (Evac Points keep their own EVAC_COST_MUL line)
  upkeepPct: number; // cost of operations: share of what each standing unit and support paid, charged every INCOME_EVERY_S
  noPause: boolean; // once the battle starts: no pause, speed locked at 1x
}
export const DIFFICULTY: Record<Difficulty, DifficultyDef> = {
  easy:   { name: "Easy",   gapMin: 30, gapMax: 45, gapFloor: 14, sizeMul: 0.6, rampPerMin: 0.15, emptyHeat: 1,   gapHeat: 0.3, toughMul: 0.6, sitesMul: 0.5, xpMul: 0.75, spreadMin: 2, spreadMax: 3, spreadS: 40, runnerPct: 5,
    budgetMul: 1, incomeMul: 1, priceStep: 0, supportMul: 1, upkeepPct: 0, noPause: false },
  medium: { name: "Medium", gapMin: 20, gapMax: 35, gapFloor: 10, sizeMul: 1,   rampPerMin: 0.25, emptyHeat: 1.5, gapHeat: 0.4, toughMul: 1,   sitesMul: 1,   xpMul: 1, spreadMin: 4, spreadMax: 6, spreadS: 60, runnerPct: 15,
    budgetMul: 1, incomeMul: 1, priceStep: 0.03, supportMul: 1.5, upkeepPct: 0, noPause: false },
  hard:   { name: "Hard",   gapMin: 15, gapMax: 26, gapFloor: 7,  sizeMul: 1.4, rampPerMin: 0.4,  emptyHeat: 2,   gapHeat: 0.5, toughMul: 1.3, sitesMul: 1.5, xpMul: 1.25, spreadMin: 5, spreadMax: 9, spreadS: 80, runnerPct: 30,
    budgetMul: 0.65, incomeMul: 0.75, priceStep: 0.1, supportMul: 2, upkeepPct: 0, noPause: true },
  insane: { name: "Insane", gapMin: 10, gapMax: 18, gapFloor: 5,  sizeMul: 2,   rampPerMin: 0.6,  emptyHeat: 3,   gapHeat: 0.6, toughMul: 1.7, sitesMul: 2,   xpMul: 1.5, spreadMin: 8, spreadMax: 12, spreadS: 100, runnerPct: 50,
    budgetMul: 0.5, incomeMul: 0.5, priceStep: 0.15, supportMul: 2.5, upkeepPct: 0.002, noPause: true },
};

// 0.20 round score and Keep fighting. Tuned often: keep them here.
export let EVAC_COST_MUL = 2; // each extra evac pad costs this many times the last
export let ZONE_EMPTY_ASK_S = 10; // 0.65: zones empty this long after evacuation: the game asks whether to end the round
export let END_NAMED = 3; // 0.65: people named in the End round dialog as left behind
export let EVAC_PAR_S = 300; // full speed points if the city empties within this long after the outbreak (0 at 3x)
export let SCORE_W_SAVED = 0.55; // round score weights (normalized by their sum)
export let SCORE_W_SPEED = 0.15;
export let SCORE_W_CITY = 0.15;
export let SCORE_W_KILLS = 0.15;
export let MEDAL_MIN_SAVED_PCT = 5; // no medal below this share saved, whatever the other parts add up to
export let ROUND_STRAGGLERS_PCT = 1; // round also ends when at most this share of people is left and nothing moves...
export let ROUND_STALL_S = 60; // ...for this long (no lift, nobody reaching a zone)
export let MAYHEM_DAMAGE_PER_POINT = 100_000; // Keep fighting: one Mayhem point per this much city damage
export let MAYHEM_XP_PER_KILL = 0.1; // Keep fighting: XP per kill after the round
export let INTACT_BONUS_PCT = 90; // city at least this intact at the end: Light Touch bonus
export let SCORCHED_BONUS_PCT = 35; // at least this much of the city wrecked: Scorched Earth bonus
export let BONUS_XP = 250;
// Evacuation: the score. Evac Points fly people out of the zone; trains carry them out on the rails.
export let EVAC_EVERY_S = 12; // seconds between lifts at one Evac Point
export let EVAC_CAP = 80; // people per lift (x crowd size)
export let EVAC_PAY = 24_000; // federal evacuation funding per person flown out (same money at any crowd size)
export let EVAC_ABORT_INF = 8; // this many infected near the pad and the lift waves off
export let SOUND_NEAR_ZOOM = 0.5; // 0.22: zombie and crowd sounds are silent until zoomed in past this (0 = all the way out, 1 = all the way in)
export let EVAC_WALK_MUL = 0.8; // 0.22: people in a zone walk to the nearest Evac Point (any distance, along the zone's streets) at this x CIV_SPEED
export let MILL_MAX_DENS = 24; // 0.30: people inside a zone don't step into a cell holding more than this (6 per m2)
export let SETTLE_DENS = 1; // 0.30.1: people/m2 above which people with nowhere to go in a zone move to emptier ground
export let WAIT_RHO = 3; // 0.30: people/m2 in the crowd waiting at an Evac Point (its area grows with the crowd)
export let EVAC_LOAD_EVERY_S = 0.5; // 0.65: while a lift is down, it loads the people at the pad this often
export let EVAC_STICK = 3; // 0.65: cells of walking a person's current pad is worth over switching (no flicker between pads)
export let EVAC_GATHER_D = 6; // cells from the pad where they stop and wait for the lift
export let EVAC_LOAD_CELLS = 15; // 0.34: a full lift's worth of crowd at a pad counts as this many cells of walking (~one lift interval at a jog)
export let EVAC_LOAD_R = 1.5; // 0.34: a pad's crowd = people within this many lift radii
export let EVAC_LOAD_MAX = 600; // 0.34: cap on that cost (cells)
export let EVAC_SEED_D = 4; // 0.34: how far out from a pad's footprint to look for the street its crowd stands on
export let AGENT_RESERVE = 25000; // slots for infected beyond the civilians

export let CIV_SPEED = 0.67; // cells per second: 0.30: a real walk, 1.34 m/s (was 2.8, a sprint)
export let CIV_SPRINT = 2.5; // 0.30: cells per second for a panicked person running flat out (5 m/s)
export let CLOCK_MUL = 30; // 0.39: the clock runs this many times real life at normal speed
export let PEOPLE_EV_CAP = 1_500_000; // 0.39: story log events kept for the whole round (recording stops past this)
export let DISTRICT_CELLS = 64; // 0.40: walking to your own door: one flow field per district this size (cells)
export let DISTRICT_FIELDS_MAX = 96; // 0.40: district fields kept at once (least recently used go; 1 byte per map cell each)

export let HOME_FIELDS_MAX = 8192; // 0.40: doorstep fields kept at once (625 bytes each)
export let DEPART_SPREAD_S = 20; // 0.40: people on a family errand set off over this many seconds after the alert (finishing up, grabbing keys)
export let GATHER_WAIT_S = 300; // 0.40: longest a family waits at home or in the zone while someone is still on the way (battle seconds)
export let ABANDON_FEAR = 0.85; // 0.40: this scared, anyone on a family errand drops it and runs
export let HOME_REACHED_CELLS = 3; // 0.40: this close to the doorstep counts as home
// 0.42: refusers (design: 2 to 4% of households, more among the elderly, small score cost, some bluff, units talk them out)
export let REFUSE_P = 0.02; // chance a household refuses to leave
export let REFUSE_P_ELDER = 0.07; // ... when anyone in it is 65 or older
export let REFUSE_BLUFF_P = 0.5; // share of refusing households that are bluffing (they break once infected come close)
export let REFUSE_BREAK_PER_S = 0.1; // resolve lost per second at full infected stimulus (bluffers start at 0.15 to 0.4, die-hards 2 to 3)
export let TEEN_SOLO_P = 0.15; // 0.42: chance a teen heads for the zone alone instead of with the family
export let GUARD_FAMILY_R = 3; // 0.42: cells: an armed adult shoots first at infected this close to their family
// 0.43: loved ones turning (design: rare enough to read as a story beat)
export let GRIEF_SIGHT_R = 12; // cells: a family member this close, with a clear view, sees someone turn
export let GRIEF_P = 0.3; // chance a witness reacts; of those: freeze, go back, refuse
export let GRIEF_FREEZE_SHARE = 0.6;
export let GRIEF_GO_BACK_SHARE = 0.25; // (the rest refuse to leave)
export let GRIEF_FREEZE_S_MIN = 3, GRIEF_FREEZE_S_MAX = 8; // seconds frozen in shock
export let GO_BACK_S = 10; // seconds someone walks back toward the one who turned before running for it
export let PERSUADE_R = 4; // cells: a unit this close talks a refuser out...
export let PERSUADE_S = 20; // ...after this many seconds of game time
export let REFUSED_W = 0.1; // a refuser still at home at the round's end counts as this much of a loss
export let REFUSER_LOST_W = 0.25; // a refuser who died at home counts as this much of a loss
export let CLASS_READY_S = 10; // 0.41 (Insane): seconds the teachers take to line a class up before it walks to the zone
export let WALK_SPREAD = 0.13; // 0.30: people's own walking pace varies by about this fraction
// 0.30 crowd model (meters and seconds unless noted). Social force (Helbing) + time-to-collision power law
// (Karamouzas 2014) + Weidmann speed-density curve.
export let CROWD_TAU = 0.5; // s: how fast a calm person reaches the speed and heading they want
export let PANIC_TAU = 0.3; // s: the same, panicked
export let BODY_R = 0.25; // m: a calm person's comfort radius (shoulders plus a little space)
export let PANIC_BODY_R = 0.17; // m: panicked people press closer
export let TTC_K = 1.5; // time-to-collision strength (Karamouzas: 1.5)
export let TTC_FOLLOW = 0.7; // how much less people brake for someone ahead walking the same way (queues keep short gaps)
export let SPEED_RHO_CELL = 1; // 1: speed from the density where they're stepping; 0: from the 3x3 cells around them
export let TTC_T0 = 3; // s: how far ahead people look for collisions (Karamouzas: 3)
export let SPACE_A = 3; // m/s2: personal-space push at contact
export let SPACE_B = 0.3; // m: how fast that push fades with distance
export let CROWD_PRESS = 3; // m/s2: a packed cell pushes people toward emptier neighbors
export let PRESS_DENS = 0.5; // people/m2 before that push starts (queues at a door pack to 3 or 4)
export let WALL_A = 6; // m/s2: push off a building at contact
export let WALL_RANGE = 0.6; // m: buildings push people within this distance
export let WALL_MIN = 0.18; // m: a person's center never gets closer than this to a wall
export let RHO_MAX = 5.4; // people/m2 where a calm crowd stops (Weidmann)
export let RHO_GAMMA = 1.913; // Weidmann curve shape
export let PANIC_RHO_MAX = 9; // people/m2 a panicked crowd will press to
export let AIM_SWAY = 0.3; // rad: people weave a little around the route direction, each at their own slow pace
export let EVAC_HURRY_OUT = 0, EVAC_HURRY = 0.4; // 0.32: speed floor (share of the way from walk to sprint) outside a zone (0: EVAC_URGENCY already has them jogging; more packed the gates into crushes) and on the way to a pad
export let EVAC_URGENCY = 0.3; // 0.30.1: fear floor for people outside a zone during an evacuation: they hurry (about 2.3 m/s)
export let FEAR_RISE = 4; // 1/s: how fast fear rises to what a person senses
export let FEAR_FADE_S = 15; // s: how long fear takes to fade once it's quiet
export let FEAR_SPREAD = 0.55; // share of the fear around them that people catch (panic is contagious)
export let FEAR_GRID_HALF = 2; // s: half-life of a scare in the air (gunfire, blasts) on the fear grid
export let HERD_MAX = 0.6; // panicked people follow those around them this much instead of their own route (Helbing)
export let PANIC_ODD_RATE = 0.08; // per second, for a panicked person: run the wrong way or freeze
export let PANIC_CLOG = 1.5; // how badly a panicked push jams a packed opening (faster is slower)
export let CLOG_RHO = 2; // people/m2 where that starts
export let CRUSH_RHO = 5; // people/m2 above which a pushing crowd starts crushing people
export let CRUSH_S = 2.5; // s of crush before someone is knocked down
export let DOWN_S = 6; // s a knocked-down person stays down (trampled to death if the crush goes on)
export let SHOVE = 3; // cells/s: how hard a close blast throws people away from it
export let NOISE_HALF = 6; // s: half-life of noise that draws infected (gunfire, explosions)
export let NOISE_MIN = 0.12; // infected follow noise above this level
// 0.67: big hordes re-steer every 2 or 4 ticks (staggered) and walk on that heading in between; anyone lunging at a
// person or close to a zone steers every tick. Counts are infected alive. INF_LOD 0 turns it off.
export let INF_LOD = 1, INF_LOD_2 = 2000, INF_LOD_4 = 6000;
/** 0.68: 1 = a sim step can spread over several frames (same results, steady frame rate); 0 = whole steps per frame. */
export let SLICED_STEP = 1;
export let INF_LOD_NEAR = 20; // cells from a zone (by the horde's route field) where they always steer every tick
export let NOISE_STRAGGLER = 7; // one infected in this many ignores noise and keeps after the people
export let FAMILY_PCT = 70; // share of people walking with family or friends (Moussaid 2010: about 70%)
// 0.37: Population groups, accurate start grouping, and armed civilians.
export let HOUSEHOLD_SHARE = 0.78; // share of people spawning in building-front households (the rest in venue/station/park crowds)
export let VENUE_CROWD_MIN = 8, VENUE_CROWD_MAX = 28; // crowd cluster size at parks, transit stations and plazas
export let GROUP_WAIT_MUL = 0.78; // ahead group members slow to this fraction when a family member falls behind
export let GROUP_COHESION_FEAR = 0.92; // fear threshold up to which households keep steering toward each other
export let CIV_ARMED_BASE = 0.08; // US baseline armed share on the street before city factor and household clustering
export let CIV_HOUSEHOLD_GUN_BONUS = 0.38; // chance another adult in an armed household also carries
export let MILITIA_FAMILY_PCT = 4; // % of armed households (size >= 2) that are a heavily armed prepper/militia family
export let CIV_SHOOT_SLOW = 0.25; // speed multiplier while an armed civilian pauses to aim and fire
export let CIV_SHOOT_PAUSE_S = 0.35; // seconds an armed civilian slows after firing a shot
export let CIV_FEAR_AIM_PENALTY = 0.45; // how much terror (fear = 1) degrades an armed civilian's accuracy
export let CIV_FF_CHANCE = 0.08; // chance a panicked missed shot (fear > 0.6) hits a nearby civilian in the line of fire
export let INF_SPEED = 1.9;
export let SHAMBLER_MUL = 0.45; // 0.30: shamblers move at this x INF_SPEED (about 1.7 m/s)
export let RUNNER_MUL = 1.35; // 0.30: runners at this x INF_SPEED (about 5 m/s, a sprint)
export let INF_WALL_PUSH = 1.5; // 0.30: how hard infected keep off building walls
export let INF_WANDER = 1.4; // 0.30.1: rad per sqrt(s): how fast an infected's heading wanders
export let INF_WANDER_BACK = 0.8; // 0.30.1: 1/s: how fast it drifts back toward the way it's going
export let INF_SPEED_GROWTH = 0.004; // per second of battle, multiplicative-ish
export let INF_HP = 100;
export let INF_HP_GROWTH = 0.004; // +0.4% per second of battle
export let CIV_JAM_DENS = 4; // people per cell before a crowd starts to jam (gates, bridges, narrow streets)
export let GATE_CLEAR_DEPTH = 6; // 0.28: people inside the zone keep walking inward at full pace until this many cells past the gate
export let GRAIN_PUSH = 0.9; // 0.28: how hard people in one cell push apart from each other (sand-grain spreading)
export let INF_LUNGE_MUL = 1.2; // infected with a live person in sight surge this much faster
export let KITE_R = 0.45; // mobile units back off when infected get within this fraction of their range
export let INF_SENSE = 14; // cells: how far infected notice a civilian (0.10: single-minded, 9 before)
export let CIV_SENSE = 15; // cells: how far civilians notice infected (0.30.1: 30 m, screams and running carry; was 6)
export let BITE_RANGE = 0.9;
export let BITE_CHANCE = 0.04; // 0.30.1: a grab has to land (was 0.2) // per tick in range
export let SAFE_BITE_MUL = 0.1; // inside a zone people barricade indoors: bites land a tenth as often
export let WALL_DPS = 4; // wall HP removed per second per infected touching it
export let WALL_MAX_ATTACKERS = 8; // only this many infected can claw at one wall cell at a time
export let WALL_HP = 8000;

// Money is real US dollars (0.14). Ground hardware and
// helicopters cost their unit price; ships and jets cost the mission (tasking or sortie with its munitions).
export let START_BUDGET = 25_000_000;
// Every starting budget (free play and each city) is doubled, then grows with the crowd size: hordes scale with
// the population, so a 200k crowd needs more than a 15k one. Square root keeps 200k (13x the people) at about 3.7x.
export let START_BUDGET_MUL = 2;
export const startBudget = (base: number, civilians: number) => Math.round(base * START_BUDGET_MUL * Math.sqrt(Math.max(1, civilians / CIVILIANS)));
export let ZONE_BASE_COST = 2_000_000;
export let ZONE_COST_PER_CELL = 1_100; // per enclosed cell (4 m^2): barricades, wire, checkpoints
// Every safe zone after the first costs much more.
export let EXTRA_ZONE_BASE = 6_000_000;
export let EXTRA_ZONE_PER_CELL = 2_200;
// Battle income: paid every INCOME_EVERY_S, per survivor in the zones, plus a bounty per kill.
export let INCOME_EVERY_S = 10;
export let INCOME_PER_SAFE = 180; // dollars per sheltered person per 10 s (emergency aid)
export let KILL_BOUNTY = 1_000;
// 0.48: Under Budget badge: any medal while spending at most this share of the starting budget plus battle income
export let UNDER_BUDGET_PCT = 0.6;
// 0.48: minimap alerts: one per kind per PING_CELL x PING_CELL square every PING_GAP_S; a ring lives PING_LIFE_S
export let PING_CELL = 24, PING_GAP_S = 10, PING_LIFE_S = 4;
// 0.49: squads. Soldiers per squad; a "building" is connected rooftop cells, split into pieces of at most
// BUILDING_MAX_CELLS (square tiles); a Sniper team's spotter carries a rifle.
export let SQUAD_GARRISON = 4, SQUAD_SNIPER = 2, SQUAD_PARA = 5;
/** 0.53: the paratroopers' grenadier (design ruling): an M320 round every GREN_RATE s that bursts GREN_SPLASH cells wide. */
export let GREN_DMG = 300, GREN_SPLASH = 1.8, GREN_MAX_HITS = 8, GREN_EVERY_S = 2, GREN_AMMO = 12, GREN_MIN_PACK = 3;
export let SQUAD_POLICE = 3, SQUAD_MILITIA = 4; // 0.52: police and militia are people too (design ruling)
export let BUILDING_MAX_CELLS = 144;
export let FORT_SPACING = 8; // 0.65: cells (16 m) between two Troops/Sniper forts; a block holds as many as fit
export let SQUAD_SPREAD = 6; // cells from where it was placed that a rooftop squad spreads over
export let SPOTTER_RATE = 2, SPOTTER_DMG = 100;
// 0.49: soldiers in the street (Paratroopers) are bitten like people (BITE_CHANCE x SOLDIER_BITE_MUL); rooftop
// soldiers can't be bitten (design ruling).
export let SOLDIER_BITE_MUL = 1;
// Design ruling: a Garrison has 4 firing points now, so each rifleman can hit softer than the old single unit did (1 = a
// full squad fires what the old Garrison fired). Upgrades may raise it later.
export let GARRISON_FIRE_MUL = 1;
// 0.50: fortifying a roof (climb up, can't fire, can be bitten) and dismounting (climb down, can't fire, out of reach)
export let FORTIFY_S = 8, DISMOUNT_S = 4;
export let REPAIR_MAX = 3; // 0.50 stopgap: most Repair Yards per battle until engineers (0.52)
export let SOLDIER_HP = 100; // a rooftop soldier (paratroopers split their squad HP)
export const SOLDIER_COLOR = "#5ef07a", SNIPER_COLOR = "#ffd54f";
/** 0.52: every soldier is a green dot; the ring around it says the job (design ruling). Engineers (0.53) get green. */
export const RING_COLOR: Partial<Record<UnitKind, string>> = { garrison: "#ef4444", sniper: "#facc15", para: "#a855f7", police: "#3b82f6", militia: "#f97316" };
export let EXTRACT_MUL = 1.5; // selling mid-battle: the unit sits out 1.5x its deploy time (at least 5 s) before it is pulled out
export let TROOPS_EXTRACT_S = 10; // 0.53.1: Troops come in slow (20 s) but the bird pulls them out in 10 s (design ruling)
export let CRUSH_SLOW_S = 0.8; // 0.25: seconds a tank or APC stays slowed after crushing infected
export let VEH_A = 4, VEH_CLEAR = 1.5, VEH_AHEAD = 5; // 0.32: people step aside from a tank/APC: push (m/s2), clearance and look-ahead (cells)
export let CRUSH_YIELD_MUL = 0.12; // 0.33: slowest crawl when civilians are in its way (it never runs people over)
export let CRUSH_CROWD_N = 6; // 0.33: people around a tank/APC that halve its speed (it slows as the crowd thickens)
export let VEH_NUDGE = 2; // 0.33: people a tank/APC may nudge into at its leading edge (they shuffle out); more, it waits
export let VEH_SLOW = 0.55; // 0.33: people next to a moving tank/APC slow to this share of their pace and edge around it
// 0.33: line of sight. Buildings block direct fire unless the shooter sees over them (heights in meters).
export let LEVEL_M = 3.5; // one building level
export let ROOF_BONUS_MAX_LV = 14; // 0.36: real cities keep real heights; the roof range bonus stops at today's tallest
export let EYE_M = 2; // a ground unit's gun height (tanks, ships and rooftop units set their own)
export let TARGET_M = 1; // aim point on an infected
// 0.33: infected don't know the map. When a bridge goes, they keep heading where they were going; the ones that reach
// the gap mill on the bank until a person in sight or noise pulls them. Within this many cells of the zone they see it.
export let INF_KNOW_D = 30;
/** 0.27: extra steps the Evac Point route charges for squeezing past a unit that plugs a street (so people walk around one when they can). */
export let SQUEEZE_COST = 30;
export let MOBILE_HURT_DPS = 6; // per infected touching an APC or squad
export let GATE_HP = 1500; // gates let civilians in but break sooner than walls (WALL_HP); 0.30.1: weaker (was 3000), a checkpoint, not a wall
export let GATE_CLOSE_S = 4; // 0.30.1: seconds for a gate to close in battle (people step clear first)
export let GATE_OPEN_S = 3; // 0.30.1: seconds for a wall section to open into a gate in battle

export type UnitKind = "garrison" | "sniper" | "turret" | "mortar" | "howitzer" | "himars" | "apc" | "tank" | "gunboat" | "battleship" | "apache" | "reaper" | "para" | "police" | "militia" | "fireengine";
/** Units the player can build directly (paratroopers arrive by ability; police and militia spawn from support buildings). */
export const BUILDABLE: UnitKind[] = ["garrison", "sniper", "turret", "mortar", "howitzer", "himars", "apc", "tank", "gunboat", "battleship", "apache", "reaper", "fireengine"];

export interface UnitSpec {
  name: string;
  foot: number; // 0.23: placement footprint, cells per side (matches how big it is drawn); footprints may not overlap
  cost: number;
  deploy: number; // seconds to set up when bought mid-battle (stronger units take longer)
  on: "building" | "ground" | "water" | "zone" | "any"; // zone: any cell inside a safe zone (air units take off from there)
  roof?: boolean; // 0.38: a ground unit that can also set up on a rooftop (the Mortar)
  /** Mobile units think for themselves: speed in cells/s, hit points, how far they roam from where you put them. */
  crushSlow?: number; // 0.25: drives over infected and crushes them; speed kept while crushing (1 = no slowdown)
  clawMul?: number; // 0.25: share of claw damage that gets through its armor
  hp?: number; // 0.24: emplacements on the street have armor too (infected claw at them); mobile units use mobile.hp
  mobile?: { speed: number; hp: number; leash: number; nav: "road" | "water" | "air"; flee: number; rearmS?: number }; // air: flies straight over everything, out of reach
  splash?: number; // cells: blast radius (infected only)
  minRange?: number; // cells: can't hit closer than this
  eye?: number; // 0.33: gun height in meters (line of sight over buildings); default EYE_M
  maxHits?: number; // most infected one shell can hit (a packed crowd shields itself)
  salvo?: number; // shells per volley, scattered around the target (battleship broadsides)
  /** 0.65: secondary guns and close-in mounts (battleship): each mount fires on its own at infected within range,
   *  direct hits only, no minimum range. rate = shots per second per mount. */
  secondary?: { range: number; rate: number; damage: number; mounts: number };
  /** 0.71: a water cannon instead of a gun (the Fire Engine): soaks ENGINE_CELLS_S burning cells a second within ENGINE_RANGE_M. */
  hose?: true;
  /** A second, slower gun with a small blast (APC autocannon). Fires on its own timer, uses the same ammo. */
  cannon?: { range: number; rate: number; damage: number; splash: number; maxHits: number };
  range: number; // cells, before roof bonus
  roofBonus: number; // extra cells of range per building height level
  rate: number; // shots per second
  damage: number;
  ammo: number; // rounds when outside the safe zone (or magazine for turret)
  reloadsInZone: boolean;
  color: string;
}

export const UNITS: Record<UnitKind, UnitSpec> = {
  garrison: {
    name: "Troops", foot: 2, cost: 1_200_000, deploy: 20, on: "building", // 0.53: flown in by UH-60 anywhere (design ruling: ~20 s)
    range: 16, roofBonus: 0.5,
    rate: 8, damage: 100, ammo: 800, reloadsInZone: true, color: "#4fc3f7",
    mobile: { speed: 2.4, hp: 400, leash: 0, nav: "road", flee: 0 }, // 0.50: walks, fortifies roofs, dismounts
  },
  sniper: {
    name: "Sniper", foot: 2, cost: 800_000, deploy: 6, on: "building", range: 22, roofBonus: 2.5,
    rate: 1.2, damage: 1000, ammo: 80, reloadsInZone: true, color: "#ffd54f",
    mobile: { speed: 2.4, hp: 200, leash: 0, nav: "road", flee: 0 }, // 0.50
  },
  turret: {
    name: "Turret", hp: 1200, foot: 2, cost: 1_100_000, deploy: 8, on: "ground", range: 14, roofBonus: 0,
    rate: 16, damage: 60, ammo: 1800, reloadsInZone: false, color: "#ff8a65",
  },
  mortar: {
    name: "Mortar", hp: 800, foot: 2, cost: 1_500_000, deploy: 10, on: "ground", roof: true, range: 48, roofBonus: 0,
    rate: 0.25, damage: 400, ammo: 60, reloadsInZone: true, color: "#c792ea", splash: 2.2, minRange: 8, maxHits: 12,
  },
  howitzer: {
    name: "Howitzer", hp: 1600, foot: 3, cost: 3_700_000, deploy: 20, on: "ground", range: 130, roofBonus: 0,
    rate: 0.1, damage: 600, ammo: 30, reloadsInZone: true, color: "#f48fb1", splash: 4, minRange: 20, maxHits: 30,
  },
  apc: {
    name: "APC", eye: 2.6, crushSlow: 0.55, clawMul: 0.25, foot: 3, cost: 4_900_000, deploy: 8, on: "ground", range: 13, roofBonus: 0,
    rate: 9, damage: 100, ammo: 300, reloadsInZone: false, color: "#80cbc4",
    cannon: { range: 17, rate: 1.2, damage: 350, splash: 1.4, maxHits: 6 },
    mobile: { speed: 7, hp: 900, leash: 50, nav: "road", flee: 7 },
  },
  himars: {
    name: "HIMARS", hp: 2000, foot: 4, cost: 5_100_000, deploy: 18, on: "ground", range: 230, roofBonus: 0,
    rate: 1 / 14, damage: 900, ammo: 12, reloadsInZone: true, color: "#ff80ab", splash: 3.5, minRange: 30, maxHits: 20, salvo: 6,
  },
  tank: {
    name: "M1 Abrams", eye: 2.9, crushSlow: 0.8, clawMul: 0.08, foot: 4, cost: 10_000_000, deploy: 15, on: "ground", range: 15, roofBonus: 0,
    rate: 10, damage: 100, ammo: 1200, reloadsInZone: false, color: "#a1887f",
    cannon: { range: 20, rate: 0.35, damage: 1800, splash: 2.5, maxHits: 14 },
    mobile: { speed: 4.5, hp: 3000, leash: 60, nav: "road", flee: 16 },
  },
  apache: {
    name: "AH-64 Apache", foot: 3, cost: 35_000_000, deploy: 12, on: "zone", range: 16, roofBonus: 0,
    rate: 10, damage: 140, ammo: 1200, reloadsInZone: false, color: "#dce775",
    cannon: { range: 22, rate: 0.7, damage: 500, splash: 2, maxHits: 8 },
    mobile: { speed: 10, hp: Infinity, leash: 80, nav: "air", flee: 999, rearmS: 15 },
  },
  reaper: {
    name: "MQ-9 Reaper", foot: 3, cost: 16_000_000, deploy: 10, on: "zone", range: 32, roofBonus: 0,
    rate: 0.35, damage: 1200, ammo: 8, reloadsInZone: false, color: "#b0bec5", splash: 2.5, maxHits: 10,
    mobile: { speed: 6, hp: Infinity, leash: 130, nav: "air", flee: 999, rearmS: 12 },
  },
  gunboat: {
    name: "Gunboat", eye: 4, foot: 4, cost: 9_000_000, deploy: 12, on: "water", range: 18, roofBonus: 0,
    rate: 6, damage: 120, ammo: Infinity, reloadsInZone: false, color: "#90caf9",
    mobile: { speed: 4.5, hp: Infinity, leash: 90, nav: "water", flee: 999 },
  },
  battleship: {
    name: "Battleship", foot: 5, cost: 12_000_000, deploy: 25, on: "water", range: 200, roofBonus: 0,
    rate: 0.3, damage: 900, ammo: Infinity, reloadsInZone: false, color: "#b0bec5", splash: 4, minRange: 12, maxHits: 25, salvo: 3,
    secondary: { range: 40, rate: 3, damage: 120, mounts: 8 }, // 0.65: 5-inch secondaries + close-in mounts: the kill ring
    mobile: { speed: 1.8, hp: Infinity, leash: 120, nav: "water", flee: 999 },
  },
  fireengine: { // 0.71: no gun; a deck gun that soaks fires near the zone (hydrants: never runs dry)
    name: "Fire Engine", eye: 2.6, crushSlow: 0.55, foot: 3, cost: 1_500_000, deploy: 10, on: "ground", range: 0, roofBonus: 0, clawMul: 0.35,
    rate: 0, damage: 0, ammo: Infinity, reloadsInZone: false, color: "#ef5350",
    hose: true,
    mobile: { speed: 6, hp: 800, leash: 10, nav: "road", flee: 7 }, // backs off from a crowd like the APC
  },
  para: {
    name: "Paratroopers", foot: 2, cost: 0, deploy: 0, on: "any", range: 15, roofBonus: 0,
    rate: 10, damage: 130, ammo: 450, reloadsInZone: false, color: "#a5d6a7", // 0.53: elite: better shots (100 -> 130)
    mobile: { speed: 2.4, hp: 500, leash: 35, nav: "road", flee: 4 }, // 0.53: elite: tougher (350 -> 500)
  },
  police: {
    name: "Police Squad", foot: 2, cost: 0, deploy: 0, on: "any", range: 14, roofBonus: 0,
    rate: 7, damage: 110, ammo: 350, reloadsInZone: false, color: "#64b5f6",
    mobile: { speed: 3.2, hp: 450, leash: 55, nav: "road", flee: 5 },
  },
  militia: {
    name: "Militia", foot: 2, cost: 0, deploy: 0, on: "any", range: 15, roofBonus: 0,
    rate: 5, damage: 90, ammo: 300, reloadsInZone: false, color: "#aed581",
    mobile: { speed: 2.6, hp: 300, leash: 40, nav: "road", flee: 4 },
  },
};

export type SupportKind = "evac" | "budget" | "repair" | "radio" | "supply" | "command" | "police" | "militia";
export const SUPPORT_KINDS: SupportKind[] = ["evac", "budget", "repair", "radio", "supply", "command", "police", "militia"];
export interface SupportSpec {
  name: string;
  foot: number; // 0.23: placement footprint, cells per side
  cost: number;
  deploy: number;
  radius: number; // cells
  color: string;
  hint: string;
}
export const SUPPORTS: Record<SupportKind, SupportSpec> = {
  evac: {
    name: "Evac Point", foot: 4, cost: 3_000_000, deploy: 10, radius: 12, color: "#fff176",
    hint: "Click a rooftop, a street or a park inside your safe zone. A helipad or landing zone: a lift lands, waits until it is full (or nobody else is on the way) and flies people out of the zone. Each person evacuated is saved for good and brings $24,000 in federal evacuation funding. Lifts wave off when infected crowd the pad.",
  },
  budget: {
    name: "Budget Office", foot: 4, cost: 1_000_000, deploy: 6, radius: 50, color: "#ffd54f",
    hint: "Click a building inside your safe zone. Cuts the cost of units and support buildings placed within 100 m by 20%.",
  },
  repair: {
    name: "Repair Yard", foot: 4, cost: 1_800_000, deploy: 8, radius: 45, color: "#4dd0e1",
    hint: "Click a building inside your safe zone. Repairs damaged walls, gates and friendly vehicles within 90 m (at half rate on Hard and Insane, where engineers do most repairs).",
  },
  radio: {
    name: "Radio Tower", foot: 4, cost: 2_000_000, deploy: 8, radius: 65, color: "#80deea",
    hint: "Click a building inside your safe zone. Expands the firing range of all units within 130 m by 40%.",
  },
  supply: {
    name: "Supply Depot", foot: 4, cost: 2_000_000, deploy: 8, radius: 50, color: "#ffb74d",
    hint: "Click a building inside your safe zone. The zone's ammo store: Chinooks land here, it adds 2 engineers and their trips from here are faster.",
  },
  command: {
    name: "Command Post", foot: 4, cost: 2_400_000, deploy: 10, radius: 50, color: "#ba68c8",
    hint: "Click a building inside your safe zone. Boosts firing rate by 30% and extends patrol range by 25% for units within 100 m.",
  },
  police: {
    name: "Precinct", foot: 4, cost: 2_600_000, deploy: 10, radius: 55, color: "#64b5f6",
    hint: "Click a building inside your safe zone. Dispatches up to 2 autonomous Police Squads that hunt infected and return to reload.",
  },
  militia: {
    name: "Armory", foot: 4, cost: 2_200_000, deploy: 8, radius: 45, color: "#aed581",
    hint: "Click a building inside your safe zone. Arms up to 2 Militia squads that guard the walls, and reinforces indoor barricades within 90 m. Up to 4 Armories per battle.",
  },
};
export let MILITIA_MAX = 4; // 0.22: most Armories per battle
export let BUDGET_DISCOUNT = 0.2;
export let REPAIR_WALL_HPS = 30;
export let REPAIR_UNIT_HPS = 25;
export let RADIO_RANGE_MUL = 1.4;
export let SUPPLY_AMMO_RATE = 0.08; // fraction of magazine restored per second
// 0.60 Supply (design ~/plans/2026-11-25-horde-0.60-supply-design.md)
export let CRATE_SMALL = 800; // small-arms rounds in one crate (one Troops magazine)
export let CRATE_VEHICLE = 300; // vehicle rounds in one crate (one APC load)
export let CRATE_PRICE_SMALL = 40_000;
export let CRATE_PRICE_VEHICLE = 60_000;
export let CRATE_PRICE_SHELLS = 120_000; // one mortar/howitzer magazine
export let CRATE_PRICE_ROCKETS = 300_000; // one HIMARS magazine
export let ENGINEERS_FREE = 4; // free engineers per safe zone
export let ENGINEERS_DEPOT = 2; // extra engineers while a Supply Depot stands in the zone
export let ENGINEERS_MAX = 12;
export let ENGINEER_PRICE = 150_000;
export let ENGINEER_SPEED = 1.4; // cells per second (a jog with a load, about 2.8 m/s)
export let ENGINEER_CLIMB_S = 3; // up or down a closed wall
export let ENGINEER_LEASH = 6; // cells past a wall
export let ENGINEER_REPAIR_HPS = 40; // wall HP per second per engineer (a Repair Yard heals 30 x REPAIR_YARD_MUL in its whole radius)
export let ENGINEER_RADIO_MUL = 1.15; // 0.60.1: an engineer under a Radio Tower walks and works this much faster (a Command Post uses COMMAND_RATE_MUL)
export let ENGINEER_NOPATH_S = 5; // 0.60.1: an engineer that found no way to its goal waits this long before searching again
// 0.62: Battle Events (mutator battle_events). Times are seconds; the first alert counts from the sirens.
export let EVENT_FIRST_S = 150, EVENT_FIRST_MAX_S = 240; // first alert, seeded between these
export let EVENT_GAP_S = 150, EVENT_GAP_MAX_S = 270; // after an event resolves, the next alert comes this long after
export let EVENTS_MAX = 3; // per battle, each kind at most once, one at a time
export let EVENT_VIP_S = 240, EVENT_CLASS_S = 300, EVENT_SCI_S = 270; // countdowns from the alert (the power station runs to the round's end)
export let EVENT_REACH_R = 4; // cells: a ground unit this close reaches the people
export let EVENT_FAR_MAX = 90; // cells: how far from the zones a picked building may be
export let EVENT_SCORE = 4, EVENT_FAIL_SCORE = 5; // points on the final score for a win / off it for a loss
export let EVENT_CASH = 4_000_000, EVENT_XP = 120; // paid at a win (x the difficulty's income scale / XP multiplier)
export let EVENT_SIEGE_R = 8, EVENT_SIEGE_N = 20, EVENT_SIEGE_S = 40; // power station: this many infected within R cells for S seconds break in
export let ENGINEER_RELOAD_FRAC = 0.4; // a unit under this share of its magazine gets an engineer
export let ENGINEER_STAIRS_S = 2;
export let AUTO_RESTOCK_FRAC = 0.25;
export let AUTO_CRATES = 10;
export let CHINOOK_ETA_MIN = 20;
export let CHINOOK_ETA_MAX = 40;
export let CHINOOK_RETRY_S = 15;
export let DEPOT_TRIP_MUL = 0.7; // trips that start at a Supply Depot take this share of the time
export let REPAIR_YARD_MUL = 0.5; // Repair Yard rate on Hard and Insane since engineers (0.60; Easy/Medium keep 1)
export let BASIC_LOAD_SMALL = 3; // spare magazines a small-arms unit carries on hand (0.60 lab: one magazine lasts ~25 s of fighting)
export let BASIC_LOAD_VEHICLE = 2;
/** Spare magazines for kinds whose magazine is small (a sniper's 80 rounds). */
export const BASIC_LOAD_KIND: Partial<Record<UnitKind, number>> = { sniper: 8 };
export let ENGINEER_CRATES = 3; // crates an engineer carries per trip (what one unit doesn't need goes on to the next)
export let SUPPLY_RETRY_S = 30; // after giving up waiting at the wall (out of reach, nothing to fill it with), no new trip for this long
export let SUPPLY_WAIT_GATE_D = 5; // cells a unit waiting for supply keeps clear of every gate
/** Free starting stock per new zone, in crates: [small arms, vehicle rounds, battery reserve in magazines]. */
export const STOCK_START: Record<Difficulty, [number, number, number]> = { easy: [60, 20, 4], medium: [40, 12, 3], hard: [20, 6, 2], insane: [12, 4, 1] };
export let COMMAND_RATE_MUL = 1.3;
export let COMMAND_LEASH_MUL = 1.25;
export let POLICE_MAX_SQUADS = 2, POLICE_SPAWN_S = 35;
export let MILITIA_MAX_SQUADS = 2, MILITIA_SPAWN_S = 30, MILITIA_BITE_MUL = 0.5;

// Medal thresholds on % of civilians evacuated (0.10: only people flown or carried out count).
export const MEDALS: [string, number, string][] = [
  ["Platinum", 75, "#b3e5fc"],
  ["Gold", 50, "#ffd54f"],
  ["Silver", 30, "#cfd8dc"],
  ["Bronze", 10, "#d7a26b"],
];


// Swimmer mutants: pink, high-HP infected that swim across rivers and canals, bypassing blown bridges.
export let SWIMMER_HP_MUL = 3.5;
export let SWIMMER_SPEED_LAND = 1.05;
export let SWIMMER_SPEED_WATER = 0.85;
export let SWIMMER_WAVE_START = 2; // wave index (0-based, so wave #3) where swimmers begin appearing naturally
export let SWIMMER_BASE_FRAC = 0.08;
export let SWIMMER_WAVE_GROWTH = 0.015;
export let SWIMMER_MAX_FRAC = 0.25;

// 0.37: Civilian weapons and country/city firearm ownership profiles.
export type CivWeaponId = 0 | 1 | 2 | 3 | 4; // 0 none, 1 pistol, 2 shotgun, 3 semi-auto rifle, 4 automatic rifle
export interface CivWeaponSpec {
  id: CivWeaponId;
  key: "none" | "pistol" | "shotgun" | "rifle" | "auto";
  name: string;
  range: number; // cells (1 cell = 2 m)
  damage: number;
  rate: number; // shots/s
  mag: number; // rounds per magazine / load
  mags: [number, number]; // [min, max] magazines carried
  accuracy: number; // calm hit probability (0..1)
  color: string;
}
export const CIV_WEAPONS: Record<CivWeaponId, CivWeaponSpec> = {
  0: { id: 0, key: "none",    name: "Unarmed",          range: 0,    damage: 0,   rate: 0,    mag: 0,  mags: [0, 0], accuracy: 0,    color: "#f5f1e6" },
  1: { id: 1, key: "pistol",  name: "9mm Pistol",       range: 8,    damage: 45,  rate: 1.8,  mag: 15, mags: [1, 3], accuracy: 0.68, color: "#ffd54f" },
  2: { id: 2, key: "shotgun", name: "12-Gauge Shotgun", range: 6.5,  damage: 115, rate: 0.85, mag: 8,  mags: [1, 3], accuracy: 0.80, color: "#ffb74d" },
  3: { id: 3, key: "rifle",   name: "Semi-Auto Rifle",  range: 13,   damage: 80,  rate: 2.2,  mag: 30, mags: [1, 3], accuracy: 0.76, color: "#ff8a65" },
  4: { id: 4, key: "auto",    name: "Automatic Rifle",  range: 12,   damage: 75,  rate: 5.5,  mag: 30, mags: [2, 3], accuracy: 0.58, color: "#ff5252" },
};

export interface CityGunProfile {
  country: "US" | "FR";
  avgHousehold: number; // census mean household size (~2.5 US, ~1.9 Paris/France)
  armedRate: number; // base adult armed share in this country
  cityFactor: number; // local urban/rural multiplier (Castle Rock > 1, NYC/Paris well below 1)
  mix: [number, number, number, number]; // relative weights for [pistol, shotgun, rifle, auto]
  militiaFactor: number; // multiplier on MILITIA_FAMILY_PCT
}

const US_MIX: [number, number, number, number] = [0.58, 0.20, 0.20, 0.02];
const US_TOWN_MIX: [number, number, number, number] = [0.46, 0.24, 0.27, 0.03];
const FR_MIX: [number, number, number, number] = [0.28, 0.52, 0.19, 0.01];

export const CITY_GUN_PROFILES: Record<string, CityGunProfile> = {
  "nyc":         { country: "US", avgHousehold: 2.4, armedRate: 0.08, cityFactor: 0.22, mix: [0.74, 0.16, 0.09, 0.01], militiaFactor: 0.2 },
  "sf":          { country: "US", avgHousehold: 2.3, armedRate: 0.08, cityFactor: 0.42, mix: [0.68, 0.18, 0.13, 0.01], militiaFactor: 0.4 },
  "la":          { country: "US", avgHousehold: 2.7, armedRate: 0.08, cityFactor: 0.50, mix: US_MIX, militiaFactor: 0.5 },
  "chicago":     { country: "US", avgHousehold: 2.4, armedRate: 0.08, cityFactor: 0.52, mix: [0.68, 0.18, 0.13, 0.01], militiaFactor: 0.5 },
  "boston":      { country: "US", avgHousehold: 2.3, armedRate: 0.08, cityFactor: 0.38, mix: [0.68, 0.20, 0.11, 0.01], militiaFactor: 0.35 },
  "dc":          { country: "US", avgHousehold: 2.2, armedRate: 0.08, cityFactor: 0.35, mix: [0.72, 0.17, 0.10, 0.01], militiaFactor: 0.3 },
  "seattle":     { country: "US", avgHousehold: 2.2, armedRate: 0.08, cityFactor: 0.78, mix: US_MIX, militiaFactor: 0.8 },
  "portland":    { country: "US", avgHousehold: 2.3, armedRate: 0.08, cityFactor: 0.85, mix: US_MIX, militiaFactor: 0.9 },
  "miami":       { country: "US", avgHousehold: 2.6, armedRate: 0.08, cityFactor: 0.95, mix: US_MIX, militiaFactor: 1.0 },
  "denver":      { country: "US", avgHousehold: 2.3, armedRate: 0.08, cityFactor: 0.95, mix: US_MIX, militiaFactor: 1.0 },
  "pittsburgh":  { country: "US", avgHousehold: 2.2, armedRate: 0.08, cityFactor: 1.05, mix: US_TOWN_MIX, militiaFactor: 1.1 },
  "omaha":       { country: "US", avgHousehold: 2.5, armedRate: 0.08, cityFactor: 1.20, mix: US_TOWN_MIX, militiaFactor: 1.25 },
  "castle-rock": { country: "US", avgHousehold: 2.8, armedRate: 0.08, cityFactor: 1.55, mix: US_TOWN_MIX, militiaFactor: 1.6 },
  "paris":       { country: "FR", avgHousehold: 1.9, armedRate: 0.022, cityFactor: 0.55, mix: FR_MIX, militiaFactor: 0.1 },
};

export function cityGunProfile(cityId?: string): CityGunProfile {
  const baseId = cityId ? cityId.split("/")[0] : "";
  const p = CITY_GUN_PROFILES[baseId];
  if (p) return { ...p, armedRate: p.country === "US" ? CIV_ARMED_BASE : p.armedRate };
  return { country: "US", avgHousehold: 2.5, armedRate: CIV_ARMED_BASE, cityFactor: 1.0, mix: US_MIX, militiaFactor: 1.0 };
}

export const VERSION = "0.71.4";

/** The campaign: fixed cities that unlock in order (a medal on one opens the next). */
export interface CityDef { id: string; name: string; seed: number; budget: number; waveMul: number; sites: number; speedMul: number; blurb: string; real?: boolean; trial?: string; recipe?: CityRecipe; clearXp?: number; intro?: string[]; areas?: AreaDef[]; realArea?: string } // 0.36: areas = a real city's battle areas; realArea = this def is one area ("<city>/<area>") // 0.35: recipe = designed campaign map; clearXp = one-time bonus for the first medal; intro = lines shown the first time // trial: hardware this city lends you before you unlock it
// 0.35: the designed campaign (src/cities/campaign.ts). Each city teaches one thing; `trial` lends the unit it
// teaches; `clearXp` is paid once, for the first medal (see campaignPace for how it is sized).
const R = CAMPAIGN_RECIPES;
export const CITIES: CityDef[] = [
  { id: "fairhaven", name: "Fairhaven", seed: R.fairhaven.seed, recipe: R.fairhaven, budget: 30_000_000, waveMul: 0.6, sites: 2, speedMul: 0.9, clearXp: 200, blurb: "A quiet river town and your first command. Learn the ropes." },
  { id: "pike-landing", trial: "tank", name: "Pike Landing", seed: R["pike-landing"].seed, recipe: R["pike-landing"], budget: 27_000_000, waveMul: 0.8, sites: 3, speedMul: 0.95, clearXp: 250, intro: ["On loan here: the M1 Abrams. Park it on a wide street where it can roll; the boardwalk and the main avenue fit it.", "A Gunboat can work the harbor and shoot over the shore."], blurb: "A harbor town with wide streets. Room for the heavy armor." },
  { id: "stonebridge", trial: "reaper", name: "Stonebridge", seed: R.stonebridge.seed, recipe: R.stonebridge, budget: 25_000_000, waveMul: 1, sites: 4, speedMul: 1, clearXp: 300, intro: ["On loan here: the MQ-9 Reaper, a drone that watches both bridges from high above.", "Only two bridges cross the river. Blow one with C4 and they have to go the long way round."],   blurb: "A wide river and only two bridges. Hold them, or blow them." },
  { id: "lakemont", trial: "moab", name: "Lakemont", seed: R.lakemont.seed, recipe: R.lakemont, budget: 26_000_000, waveMul: 1.1, sites: 4, speedMul: 1.05, clearXp: 350, intro: ["On loan here: the MOAB, the biggest bomb short of a nuke. Drop it where the hordes bunch up on the shore.", "The lake splits the town. One zone will not reach everyone; think about two."],   blurb: "A lake in the middle of town. One zone can't reach everyone." },
  { id: "highgate", name: "Highgate", seed: R.highgate.seed, recipe: R.highgate, budget: 24_000_000, waveMul: 1.25, sites: 5, speedMul: 1.05, clearXp: 400, intro: ["The towers on the point see a long way. Put snipers on the tallest roofs, and watch the bridges on the west channel."],   blurb: "Towers on a peninsula. The rooftops see for miles." },
  { id: "tidewater", name: "Tidewater", seed: R.tidewater.seed, recipe: R.tidewater, budget: 24_000_000, waveMul: 1.4, sites: 5, speedMul: 1.1, clearXp: 450, intro: ["The harbor is deep. A Battleship can sit in the estuary and shell both banks, and Gunboats can patrol the river."],  blurb: "A deep harbor. Bring the navy in close." },
  { id: "seven-isles", name: "Seven Isles", seed: R["seven-isles"].seed, recipe: R["seven-isles"], budget: 22_000_000, waveMul: 1.55, sites: 6, speedMul: 1.1, clearXp: 500, intro: ["Every island is joined by bridges. Hold the bridges or you will fight on every shore; air units cover more than one island."],  blurb: "Islands and bridges. Rule the air." },
  { id: "marrow-delta", name: "Marrow Delta", seed: R["marrow-delta"].seed, recipe: R["marrow-delta"], budget: 20_000_000, waveMul: 1.7, sites: 7, speedMul: 1.15, clearXp: 550, intro: ["The river splits three ways. Artillery behind the water can reach every branch; a Barrage clears a bridgehead."],  blurb: "The river splits three ways. Artillery country." },
  { id: "port-royal", name: "Port Royal", seed: R["port-royal"].seed, recipe: R["port-royal"], budget: 20_000_000, waveMul: 1.9, sites: 8, speedMul: 1.15, clearXp: 600, intro: ["Everything is unlocked now, the Tactical Nuke too. One per battle. Make it count, and keep your own people clear.", "Coast, river and lake together. Everything you have learned, all at once."], blurb: "Coast, river and lake. Everything you've learned, all at once." },
];
/** 0.34 and earlier campaign ids: a save with medals on N of them opens the first N+1 new cities. */
export const LEGACY_CAMPAIGN_IDS = ["ashford", "millbrook", "harrow-bay", "lowmoor", "redwater", "granite-falls", "port-kessel", "cinder-hill"];
/** Generated maps for the Daily Challenge (campaign cities stay out of it); knobs from the old campaign rows. */
export const DAILY_GENERATED: CityDef[] = [
  { id: "daily-small", name: "Harrow Bay", seed: 1234, budget: 24_000_000, waveMul: 1, sites: 4, speedMul: 1, blurb: "A generated city." },
  { id: "daily-mid", name: "Redwater", seed: 31337, budget: 22_000_000, waveMul: 1.3, sites: 5, speedMul: 1.05, blurb: "A generated city." },
  { id: "daily-big", name: "Cinder Hill", seed: 666, budget: 18_000_000, waveMul: 1.8, sites: 7, speedMul: 1.15, blurb: "A generated city." },
];

const keySeed = (k: string) => { let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return (h >>> 0) || 1; };
/** 0.36: one battle area of a real city. `key` = "<city>/<area>", used for bests, plans and the Sim. */
export interface AreaDef { id: string; key: string; name: string; seed: number; budget: number; waveMul: number; sites: number; speedMul: number; trial?: string; stands: Stand[] }
/** Real cities (src/realcity/catalogue.ts), each with the battle areas baked into src/realcity/data. A city with no
 *  baked data yet falls back to its old single map (src/realcities.ts) when it has one. */
export const REAL_CITIES: CityDef[] = CATALOGUE.map(c => {
  const baked = REAL_DATA[c.id];
  const areas: AreaDef[] = baked ? c.areas.filter(a => baked.areas[a.id]).map(a => ({
    id: a.id, key: `${c.id}/${a.id}`, name: a.name, seed: keySeed(`${c.id}/${a.id}`),
    budget: a.budget ?? c.budget, waveMul: a.waveMul ?? c.waveMul, sites: a.sites ?? c.sites, speedMul: c.speedMul, trial: c.trial, stands: baked.areas[a.id].stands,
  })) : [];
  return { id: c.id, trial: c.trial, name: c.name, seed: c.seed, budget: c.budget, waveMul: c.waveMul, sites: c.sites, speedMul: c.speedMul, real: true, blurb: c.blurb, areas };
}).filter(c => c.areas.length || REAL_CITY_MAPS[c.id]); // 0.36 ships what is baked; the rest show once baked
export function areaByKey(key: string): { city: CityDef; area: AreaDef } | undefined {
  const [cid] = key.split("/"), city = REAL_CITIES.find(c => c.id === cid), area = city?.areas?.find(a => a.key === key);
  return city && area ? { city, area } : undefined;
}
/** A playable CityDef for one area (what playCity, bests and plans use). */
export function areaCity(key: string): CityDef | undefined {
  const f = areaByKey(key); if (!f) return undefined;
  const { city, area } = f;
  return { id: area.key, name: `${area.name}, ${city.name}`, seed: area.seed, budget: area.budget, waveMul: area.waveMul, sites: area.sites, speedMul: area.speedMul, trial: area.trial, real: true, realArea: area.key, blurb: city.blurb };
}
export const ALL_CITIES: CityDef[] = [...CITIES, ...REAL_CITIES];
/** 0.35: any city a battle can be on, by id (campaign, real, generated daily). */
export function cityById(id: string): CityDef | undefined { return id.includes("/") ? areaCity(id) : [...ALL_CITIES, ...DAILY_GENERATED].find(c => c.id === id); }

/** Battle mutators: optional rule modifiers for custom runs and Daily Challenges. */
export type MutatorId = "titan_strain" | "swimmer_surge" | "blitz_hordes" | "supply_shortage" | "fragile_walls" | "blood_money" | "battle_events";
export const MUTATOR_IDS: MutatorId[] = ["titan_strain", "swimmer_surge", "blitz_hordes", "supply_shortage", "fragile_walls", "blood_money", "battle_events"];
export interface MutatorSpec {
  id: MutatorId;
  name: string;
  short: string;
  desc: string;
  color: string;
}
export const MUTATORS: Record<MutatorId, MutatorSpec> = {
  titan_strain: {
    id: "titan_strain", name: "Titan Strain", short: "2.5x HP, +35% budget",
    desc: "Infected have 2.5x HP, but your starting budget is 35% higher.", color: "#ff8a65",
  },
  swimmer_surge: {
    id: "swimmer_surge", name: "Amphibious Surge", short: "35% Swimmers, -25% boats",
    desc: "35% of every horde wave are Swimmer mutants from wave 1. +20% starting budget and 25% cheaper boats.", color: "#ff66d1",
  },
  blitz_hordes: {
    id: "blitz_hordes", name: "Blitz Hordes", short: "Fast waves, +50% bounty",
    desc: "Horde waves arrive 35% faster and move 15% faster, but kill bounties pay 50% more.", color: "#ffd54f",
  },
  supply_shortage: {
    id: "supply_shortage", name: "Supply Shortage", short: "Thin zone stock, slow Chinooks, +30% budget",
    desc: "Each safe zone starts with half the usual ammo stock and Chinook restocks take 50% longer. +30% budget, Supply Depots cost 50% less.", color: "#ffb74d",
  },
  fragile_walls: {
    id: "fragile_walls", name: "Crumbling Barricades", short: "50% wall HP, +30% roof range",
    desc: "Walls and gates have 50% HP, but roof units (Troops and Snipers) gain +30% firing range and Repair Yards cost 25% less.", color: "#4dd0e1",
  },
  blood_money: {
    id: "blood_money", name: "Blood Money", short: "-25% budget, 2x battle income",
    desc: "Start with 25% less budget, but survivor tax and kill bounties during battle are doubled.", color: "#ba68c8",
  },
  battle_events: { // 0.62
    id: "battle_events", name: "Battle Events", short: "2-3 incidents, score on the line",
    desc: "Two or three incidents during the battle, each from real people in the city: the Mayor sheltering in a meeting, a class trapped at school, a research team, the power station crew. Answer in time: a win adds score, money and XP; a loss costs score.", color: "#ffd54f",
  },
};

/** Deterministic daily challenge for a UTC or local date string (YYYY-MM-DD). */
export function todayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function dailyChallengeFor(dateStr = todayDateStr()): { date: string; city: CityDef; mutators: MutatorId[]; seed: number } {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const next = () => {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
  const pool = [...REAL_CITIES, ...DAILY_GENERATED]; // 0.35: campaign cities are designed maps, not in the daily
  const pick = pool[Math.floor(next() * pool.length)];
  const city = pick.areas?.length ? areaCity(pick.areas[Math.floor(next() * pick.areas.length)].key)! : pick; // 0.36: a real city's area
  const m1 = Math.floor(next() * MUTATOR_IDS.length);
  let m2 = Math.floor(next() * (MUTATOR_IDS.length - 1));
  if (m2 >= m1) m2++;
  const seed = ((h ^ city.seed) >>> 0) || 1337;
  return { date: dateStr, city, mutators: [MUTATOR_IDS[m1], MUTATOR_IDS[m2]], seed };
}

/** Battle abilities: bought with budget while planning (each purchase is one use), fired during the battle. */
export type AbilityKind = "airstrike" | "firebomb" | "para" | "supply_drop" | "barrage" | "moab" | "nuke" | "a10" | "cluster" | "tomahawk" | "gunship" | "maffs" | "bucket";
export interface AbilitySpec { name: string; cost: number; max: number; delay: number; color: string; hint: string } // max: available per battle (real-world stockpiles)
export const ABILITIES: Record<AbilityKind, AbilitySpec> = {
  airstrike: { name: "Airstrike", cost: 1_200_000, max: 12, delay: 3, color: "#ff5252",
    hint: "Click where the run starts, then where it ends. An F-15E Strike Eagle drops a stick of bombs 3 s later, demolishing buildings and cratering streets. Hurts civilians too." },
  firebomb: { name: "Napalm", cost: 600_000, max: 6, delay: 1.5, color: "#ff9100", // 0.69: the Firebomb restyled (id kept for saves)
    hint: "Click where the run starts, then where it ends. A strike jet lays a strip of napalm that burns about 30 s. Infected walk into it and burn; people run from it and go around. Hurts civilians caught under it." },
  para: { name: "Paratroopers", cost: 2_400_000, max: 10, delay: 3, color: "#a5d6a7", // 0.53: elite, quick to deploy (4 -> 3 s)
    hint: "Click a street or roof. A C-130J Hercules flies over and drops an elite airborne squad on parachutes 3 s later, with a grenadier. Up to 6 squads can be deployed at a time." },
  supply_drop: { name: "Supply Drop", cost: 500_000, max: 8, delay: 3.5, color: "#4fc3f7",
    hint: "Click near your units or walls. A C-130J drops 4 GPS-guided supply crates 3.5 s later: refills 100% ammo, heals mobile units, repairs walls within 70 m, and leaves an active field depot for 45 s." },
  barrage: { name: "Artillery Barrage", cost: 900_000, max: 8, delay: 6, color: "#f48fb1",
    hint: "Click a spot. An off-map howitzer battery fires a 16-shell fire mission over 5 s into a 56 m circle, 6 s after the call. Craters streets, collapses buildings. Hurts civilians too." },
  moab: { name: "MOAB", cost: 2_500_000, max: 2, delay: 8, color: "#ffcc80",
    hint: "Click a spot. An MC-130 drops a GBU-43 MOAB 8 s later: a 56 m blast that kills everything in it, civilians included, flattens buildings and batters walls." },
  maffs: { name: "MAFFS Water Drop", cost: 900_000, max: 4, delay: 5, color: "#4fc3f7", // 0.71
    hint: "Click where the run starts, then where it ends. A C-130 with a MAFFS tank lays a long line of water 5 s later: it puts out park and street fires and wets the line so it won't catch for 2 minutes. Building fires are only knocked down partway. Over your zone it asks you to confirm: people under it are knocked down, a few may die." },
  bucket: { name: "Black Hawk Bucket", cost: 700_000, max: 6, delay: 6, color: "#81d4fa", // 0.71
    hint: "Click a fire. A UH-60 Black Hawk with a water bucket drops on it 6 s later, then keeps working for 2.5 minutes: it refills at the nearest water (the river, or far off at the edge of town if there is none) and drops on the burning cell nearest your spot each time. It leaves when nothing burns there. Building fires are only knocked down partway; over your zone it asks you to confirm." },
  a10: { name: "A-10 Strafing Run", cost: 400_000, max: 6, delay: 3, color: "#90a4ae",
    hint: "Click where the run starts, then where it ends. An A-10 Thunderbolt II rakes the line with its 30 mm GAU-8 cannon 3 s later: a narrow, deadly path that barely scratches buildings. Hurts civilians on the line." },
  cluster: { name: "Cluster Bomb", cost: 1_100_000, max: 8, delay: 4, color: "#ffab91",
    hint: "Click a spot. A strike jet releases a CBU-97 that scatters 50 bomblets over a 64 m circle 4 s later. Shreds crowds, light on buildings. Hurts civilians too." },
  tomahawk: { name: "Tomahawk", cost: 2_000_000, max: 8, delay: 10, color: "#e0e0e0",
    hint: "Click a spot. A Tomahawk cruise missile from a destroyer offshore hits it 10 s later: a precise 14 m blast that destroys whatever is there, building included." },
  gunship: { name: "AC-130 Gunship", cost: 1_600_000, max: 3, delay: 5, color: "#ce93d8",
    hint: "Click a spot. An AC-130 flies in from the nearest edge and circles it 40 s at a time (it leaves to refuel and comes back, all battle) with a 25 mm Gatling, 40 mm Bofors and 105 mm howitzer, firing only at infected. Select it with Move/Aim: right-click sends it somewhere new, Delete sends it home (cancel before it arrives to get the charge back)." },
  nuke: { name: "Tactical Nuke", cost: 28_000_000, max: 2, delay: 15, color: "#76ff03",
    hint: "LAST RESORT. Click a spot. 15 s later a tactical nuclear warhead erases everything within 160 m: infected, civilians (even inside a zone), walls and buildings. Fallout lingers 90 s and kills anything that stays in it. Costs 500 XP." },
};
export let BARRAGE_RADIUS = 14, BARRAGE_SHELLS = 16, BARRAGE_S = 5, BARRAGE_SPLASH = 4, BARRAGE_DMG = 700;
export let MOAB_RADIUS = 28, MOAB_WALL_DMG = 5000;
export let NUKE_RADIUS = 80, FALLOUT_RADIUS = 65, FALLOUT_S = 90, FALLOUT_DPS = 400, FALLOUT_CIV_P = 0.03; // civilian death chance per 0.2 s
export let NUKE_XP_PENALTY = 500;
export let A10_WIDTH = 1.6, A10_DMG = 3000, A10_LEN = 80;
export let CLUSTER_RADIUS = 16, CLUSTER_BOMBLETS = 50, CLUSTER_SPLASH = 1.6, CLUSTER_DMG = 900;
export let TOMAHAWK_RADIUS = 7;
export let PARA_LIVE_MAX = 6; // 0.32: paratrooper squads on the ground (or inbound) at once
export let GUNSHIP_RADIUS = 30, GUNSHIP_S = 40, GUNSHIP_HOW_DMG = 2200, GUNSHIP_HOW_EVERY = 3, GUNSHIP_HOW_SPLASH = 4;
// 0.46: AC-130U guns. 25 mm GAU-12 Gatling on stragglers, 40 mm L/60 Bofors on small groups, 105 mm (above) on packs
// of at least G105_MIN. 25 mm + 40 mm = 2100 damage/s on single targets, the old 30 mm's total.
export let G25_DMG = 50, G25_RATE = 30, G40_DMG = 300, G40_RATE = 2, G40_SPLASH = 1.0, G105_MIN = 10;
export let GUNSHIP_SPEED = 60; // 0.46: cells/s flying in, to a new spot or home (AC-130 cruise about 130 m/s)
export let GUNSHIP_REFUEL_S = 45; // 0.32: after each 40 s on station it flies off the map to refuel and comes back, for the rest of the battle
export let AIRSTRIKE_LEN = 70; // cells, longest run
export let AIRSTRIKE_RADIUS = 3.5;
export let FIRE_RADIUS = 5, FIRE_RADIUS_PARK = 8, FIRE_S = 12, FIRE_DPS = 160;
/** 0.69 fire grid: burn time is kept in FIRE_Q-second quanta (a byte; 0.70: 1 s quanta, up to ~4 min); burn decays every
 *  FIRE_TICK_S. An infected that walks out of fire burns on for AFTERBURN_S at AFTERBURN_DPS. People feel fire FIRE_FEAR cells off. */
export let FIRE_Q = 1, FIRE_TICK_S = 1, AFTERBURN_S = 2, AFTERBURN_DPS = 60, FIRE_FEAR = 8;
/** 0.71.3 heat: next to the flames (1 cell, 2 m) infected and people catch fire as if they stood in it; 2 cells off they
 *  lose HEAT_DPS_2 a second; 3 cells off only infected take HEAT_DPS_3 (people have CIV_HEAT_HP; soldiers their own hp). */
export let HEAT_DPS_2 = 30, HEAT_DPS_3 = 10, CIV_HEAT_HP = 100;
/** 0.71.3: people's routes treat cells within HEAT_CLOSE of the flames as closed, and they don't step closer once inside. */
export let HEAT_CLOSE = 1;
/** 0.71.4: soldiers on foot keep out of fire and every cell its heat hurts in (HEAT_DPS_2 reaches 2 cells): routes and steps. */
export let FOOT_HEAT_CLOSE = 2;
/** 0.71.3: a soldier with nobody shooting, biting or burning them for SOLDIER_REGEN_QUIET_S heals SOLDIER_REGEN_HPS a
 *  second (the squad's medic), up to SOLDIER_REGEN_CAP of full health, never all the way. Vehicles don't heal. */
export let SOLDIER_REGEN_HPS = 1, SOLDIER_REGEN_CAP = 0.8, SOLDIER_REGEN_QUIET_S = 10;
/** 0.70 spread: every FIRE_SPREAD_S each burning cell with fuel makes FIRE_SPREAD_TRIES tries at a cell within its reach
 *  (FIRE_REACH_* cells, stretched downwind by FIRE_WIND_REACH_* for light/strong wind); a try lights a fuel cell with
 *  chance FIRE_IGNITE_* (FIRE_UPWIND_MUL of that against the wind). Past FIRE_CELLS_CAP burning cells the chance falls
 *  with (cap / burning)^2: spread slows, the player's own fires always light. */
export let FIRE_SPREAD_S = 0.5, FIRE_SPREAD_TRIES = 2, FIRE_CELLS_CAP = 12000;
export let FIRE_REACH_PARK = 1.6, FIRE_REACH_BLD = 2.4, FIRE_WIND_REACH_LIGHT = 0.8, FIRE_WIND_REACH_STRONG = 1.8;
export let FIRE_IGNITE_PARK = 0.5, FIRE_IGNITE_BLD = 0.12, FIRE_UPWIND_MUL = 0.25;
/** 0.70: burn time of a cell lit by spread or a strike: parks FIRE_PARK_S, buildings FIRE_BLD_S + FIRE_BLD_PER_FLOOR_S a floor. */
export let FIRE_PARK_S = 20, FIRE_BLD_S = 120, FIRE_BLD_PER_FLOOR_S = 15;
/** 0.70 wind: rolled from the seed; every WIND_SHIFT_S it turns up to WIND_TURN_MAX radians and may change strength. */
export let WIND_SHIFT_S = 180, WIND_TURN_MAX = 0.785, WIND_STR_CHANGE_P = 0.3;
/** 0.70: damage a burned-out building cell is left with (gutted: counts nearly whole in the city score, never collapses);
 *  the civilians' field rebuilds at most every FIRE_CIV_REBUILD_S while fire keeps changing. */
export let FIRE_GUT_DMG = 170, FIRE_CIV_REBUILD_S = 2;
/** 0.71 water: how long cells stay wet after an engine sprays them / after a drop; damage to a building cell put out before it burned out. */
export let WET_SPRAY_S = 90, WET_DROP_S = 120, FIRE_SCORCH_DMG = 60;
/** 0.71 Fire Engine: hose reach, cells soaked a second, burn seconds one soak takes off, how far outside a zone it may go. */
export let ENGINE_RANGE_M = 50, ENGINE_CELLS_S = 8, ENGINE_KNOCK_S = 25, FIRE_ENGINE_LEASH_M = 20;
/** 0.71 water drops: the MAFFS line (cells), burn seconds a drop takes off a building cell (ground fire goes out),
 *  people under a drop: seconds knocked down and the chance one dies. */
export let MAFFS_LEN_MAX = 60, MAFFS_W = 8, MAFFS_BLD_KNOCK_S = 40, WATER_KNOCK_DOWN_S = 4, WATER_DEATH_P = 0.02;
/** 0.71 Black Hawk bucket: drop radius (cells), how far from the picked point later drops look for fire (cells), time on
 *  station, flight speed (cells/s), dip time. */
export let BUCKET_R = 3, BUCKET_PICK_R = 15, BUCKET_STATION_S = 150, BUCKET_SPEED = 35, BUCKET_FILL_S = 6;
/** 0.70: our troops burn. A soldier in fire loses FIRE_SOLDIER_DPS (SOLDIER_HP 100: about 2.5 s); a vehicle or
 *  emplacement only after FIRE_VEH_DELAY_S in fire, then FIRE_VEH_HP_PER_S of its hp a second. */
export let FIRE_SOLDIER_DPS = 40, FIRE_VEH_DELAY_S = 4, FIRE_VEH_HP_PER_S = 0.03;
/** 0.70: weapons that start fires. The nuke lights NUKE_IGNITE_IN of the fuel inside its blast and a ring out to
 *  NUKE_IGNITE_R_MUL x its radius (NUKE_IGNITE_RING at the blast edge, falling to 0); the MOAB and Tomahawk make
 *  BLAST_IGNITE_N tries (the MOAB 4x); a bomb, shell, bomblet or 30 mm burst starts one with chance *_P on fuel. */
export let NUKE_IGNITE_IN = 0.6, NUKE_IGNITE_R_MUL = 1.5, NUKE_IGNITE_RING = 0.35, BLAST_IGNITE_N = 3;
export let BOMB_IGNITE_P = 0.15, SPARK_SHELL_P = 0.06, SPARK_CLUSTER_P = 0.02, SPARK_A10_P = 0.01;
export let FIRE_ROUTES_PER_STEP = 3; // 0.69: blocks a step works out a way around active fire for (people who feel its heat ask)
/** 0.69 Napalm (the Firebomb restyled): a strip up to NAPALM_LEN_MAX cells long and NAPALM_W wide, burning NAPALM_S. */
export let NAPALM_LEN_MAX = 30, NAPALM_W = 5, NAPALM_S = 30;
/** 0.69 Fire Charge: planted like C4, lit on command: a FIRE_CHARGE_R disc burning FIRE_CHARGE_S. */
export let FIRE_CHARGE_R = 4, FIRE_CHARGE_S = 45, FIRE_CHARGE_COST = 250_000;
/** 0.69: strike kinds that aren't abilities, by their display name (stats page, end report). */
export const STRIKE_NAMES: Record<string, string> = { firecharge: "Fire Charge" };
export let SUPPLY_DROP_RADIUS = 35; // cells (70 m)
export let SUPPLY_DROP_WALL_HP = 2500;
export let SUPPLY_CRATE_S = 45;
export let SUPPLY_CRATE_RADIUS = 22; // cells (44 m)
/** Bridge charges: planted on a bridge while planning, blown during the battle. The bridge becomes river. */
export let C4_COST = 250_000;

/** APCs hold a post outside the zone; out of ammo they drive into the zone, reload, and drive back. */
export let APC_RELOAD_S = 6;
/** 0.65: tanks, APCs, police and militia head home for ammo below this share of a magazine (spares count). */
export let AMMO_RTB = 0.3;

/** Fuel depots: a few per map, set off during the battle for one huge blast (civilians too). */
export let DEPOTS = 5, DEPOT_RADIUS = 11;

/** Terrain & structural damage from heavy ordnance and explosions. */
// 0.38: no-fire band. Artillery, mortars and called-in strikes that crater can't land this close to the safe zone,
// a building holding a rooftop unit or support, or a building touching the zone (protects rooftop positions and the
// zone's own buildings). The nuke and the MOAB are the outside controller's call: allowed anywhere, with a warning.
export let NOFIRE_M = 20; // m: artillery units, mortars, barrage, firebomb, cluster, AC-130 105 mm
export let NOFIRE_BIG_M = 30; // m: airstrike bomb runs and Tomahawks (bigger blasts)
export let NOFIRE_SCAN_M = 32; // m: how far out the band's distance field is worked out (>= the largest band)
/** 0.38: armed guards on the wall walk. Not units: part of every standing wall and gate. Posts sit about every
 *  GUARD_SPACING cells along the perimeter, one at each gate; they fire outward only, slower as their wall cell loses
 *  HP, and a post dies for good when its wall or gate cell is destroyed. */
export let GUARD_SPACING = 12; // cells (24 m) between posts on a wall
export let GUARD_GATE_SPACING = 5; // cells: one post per gate opening
export let GUARD_RANGE = 12; // cells (24 m) out from the wall
export let GUARD_RATE = 1.2; // shots/s per post at full wall HP
export let GUARD_DAMAGE = 100; // 5.56 mm, like a Garrison rifle
export let GUARD_ACC = 0.55; // hit chance per shot
export let GUARD_EYE_M = 4; // eye height on the wall walk (sees down the wall face, over the crowd)
export let ZONE_GUARD_COST_MUL = 1.04; // the zone (walls and gates) costs 4% more for its guards
/** 0.38: building demolition. Charges planted on a building while planning (or in battle), blown in battle. A
 *  controlled demolition: the building drops into its footprint as rubble and spills a little into the streets
 *  beside it. Rubble slows everyone; it clears a sight line or chokes a road. */
export let DEMO_COST = 300_000;
export let DEMO_MAX_CELLS = 500; // the most building cells one charge brings down (a block, not a district)
export let DEMO_SPILL = 2; // cells of rubble pushed into the street around the footprint
/** 0.38: hidden carriers. A few people were bitten before the warning; they turn at random during the first
 *  CARRIER_WINDOW_S seconds of the outbreak, wherever they are, unless they already made it into a safe zone. */
export let CARRIER_PCT = 0.3; // % of civilians
export let CARRIER_WINDOW_S = 120;
export let STRUCT_DMG_MORTAR = 45;
export let STRUCT_DMG_BATTLESHIP = 85;
export let STRUCT_DMG_HOWITZER = 110;
export let STRUCT_DMG_AIRSTRIKE = 160;
export let STRUCT_DMG_DEPOT = 240;
export let STRUCT_DMG_FIREBOMB = 40;
export let SCAR_PX = 4; // 0.23: pixels per cell in the ground-damage layer
export let SMOKE_MAX = 400; // most smoke puffs at once
export let SMOKE_S = 10; // seconds a plume lasts
export let SMOKE_WIND = 0.6; // cells per second the smoke drifts
export let CRATER_SLOW_MUL = 0.6; // 0.23: speed at the bottom of a crater (rough ground, eases toward the rim)
export let RUBBLE_SLOW_MUL = 0.7; // 30% movement slow through deep shell craters and collapsed building rubble

export type DeployVehicle = "helo_uh60" | "helo_ch47" | "c130_apc" | "c130_para" | "naval" | "ground";
export interface UnitInfoSpec {
  role: string;
  transport: string;
  vehicle: DeployVehicle;
  structDmg: string;
  desc: string;
  specials: string[];
}
export const UNIT_INFO: Record<UnitKind, UnitInfoSpec> = {
  garrison: {
    role: "Infantry Squad",
    transport: "UH-60 Black Hawk, anywhere (20 s)",
    vehicle: "helo_uh60",
    structDmg: "None (5.56mm carbines)",
    desc: "Four riflemen flown in by helicopter anywhere on the map: onto a roof, where they dig into a sandbag fortification, or a street or park, inside or outside your zone. Slower to arrive than Paratroopers. Fortified, they hold perimeters and mow down packed runners; on the street they go where you send them. A city block holds as many forts as fit, at least 16 m apart.",
    specials: ["+1 m range per building floor", "Infinite ammo when inside Safe Zone", "Lost soldiers can be replaced in battle (U)"],
  },
  sniper: {
    role: "Precision Anti-Materiel Team",
    transport: "UH-60 Black Hawk rooftop insertion",
    vehicle: "helo_uh60",
    structDmg: "None (.50 BMG precision)",
    desc: "A sniper and a spotter on a tall building. The sniper one-shots standard infected from far away; the spotter covers the roof with a rifle. Forts stand at least 16 m apart.",
    specials: ["+5 m range per building floor (press {key:view.heights} for heights)", "1,000 dmg/shot counters high-HP Swimmer mutants", "Infinite ammo when inside Safe Zone"],
  },
  turret: {
    role: "Automated Rotary Sentry",
    transport: "CH-47 Chinook heavy sling-load",
    vehicle: "helo_ch47",
    structDmg: "None (7.62mm minigun)",
    desc: "Autonomous radar-guided rotary cannon placed on streets or parks. Blistering 16 rds/s rate of fire shreds waves at choke points.",
    specials: ["1,800-round drum (does not auto-reload from Safe Zone)", "Pair with a Supply Depot (Cargo Drones) or Supply Drop to keep fed", "Air-lifted by CH-47 Chinook mid-battle"],
  },
  mortar: {
    role: "Indirect-Fire Mortar Pit",
    transport: "CH-47 Chinook artillery sling-load",
    vehicle: "helo_ch47",
    structDmg: "Medium (craters roads, chips building floors)",
    desc: "81mm high-angle mortar crew that lobs HE shells into dense crowds beyond 16 m. Repeated shelling craters streets and collapses weakened buildings.",
    specials: ["4.4 m blast radius (up to 12 infected per shell)", "Cratered streets and rubble slow infected by 30%", "Never fires into your own Safe Zone"],
  },
  howitzer: {
    role: "155mm Heavy Field Artillery",
    transport: "CH-47 Chinook heavy artillery lift",
    vehicle: "helo_ch47",
    structDmg: "Heavy (demolishes buildings into rubble, deep craters)",
    desc: "Long-range 155mm artillery battery spanning 260 m. Obliterates distant horde columns, shears floors off buildings, and turns city blocks into rubble.",
    specials: ["8.0 m blast radius (up to 30 infected per shell)", "Demolishes outside buildings into walkable rubble", "Minimum range 40 m; safe-zone fire-control lock"],
  },
  fireengine: {
    role: "Fire Engine Company",
    transport: "Driven in from the nearest station (10 s)",
    vehicle: "ground",
    structDmg: "None (water)",
    desc: "A pumper with a deck gun. It works only in and near the safe zone (fire crews won't drive into the horde): it soaks every fire within 50 m on its own, cells inside the zone first, and can wet an area ahead of a fire to make a firebreak. It has no gun; infected tear at it like any vehicle.",
    specials: ["Puts out fires within 50 m, the zone first", "Wet order: soak buildings ahead of a fire", "Hydrants: never runs dry", "Only inside a zone or within 20 m of it"],
  },
  apc: {
    role: "Mechanized Infantry Carrier",
    transport: "C-130J Heavy LAPES Parachute Drop",
    vehicle: "c130_apc",
    structDmg: "None (7.62 mm coax machine gun + 25 mm Bushmaster autocannon)",
    desc: "Armored vehicle with a coax machine gun and a 25 mm autocannon that fires small high-explosive bursts into packs. Patrols roads, hunts infected chasing civilians, retreats when swarmed, and drives back into the Safe Zone to reload and repair.",
    specials: ["Air-dropped via C-130J heavy cargo chutes mid-battle", "Dismounts a Mechanized Rifle Team upon first contact", "900 HP armor; reloads in 6 s (3 s with Supply Depot)"],
  },
  gunboat: {
    role: "Riverine Patrol Craft",
    transport: "Naval river transit",
    vehicle: "naval",
    structDmg: "None (twin .50 cal mounts)",
    desc: "Fast armored patrol boat that cruises rivers and canals, gunning down hordes along the banks and intercepting river-crossing Swimmer mutants.",
    specials: ["Unlimited ammunition and immune to land infected", "Patrols within 180 m of its assigned river post", "25% cheaper during Amphibious Surge mutator"],
  },
  battleship: {
    role: "Offshore Naval Fire Support",
    transport: "Naval heavy deployment",
    vehicle: "naval",
    structDmg: "Heavy (naval gunfire demolishes structures & craters land)",
    desc: "Heavily armed warship whose main batteries fire 3-shell broadsides up to 400 m inland, smashing hordes and leveling buildings across half the city.",
    specials: ["3-shell salvos, 8.0 m blast radius each, heavy structural demolition", "Secondary guns and close-in mounts kill infected within 80 m of the hull", "Unlimited ammunition and invulnerable on water", "Click in Move Map mode to set target priority"],
  },
  himars: {
    role: "Rocket Artillery (M142 HIMARS)",
    transport: "C-130J roll-off delivery",
    vehicle: "helo_ch47",
    structDmg: "Heavy (GMLRS rockets crater and collapse)",
    desc: "Truck-mounted rocket launcher that ripples 6 guided rockets at the thickest crowd up to 460 m away, then reloads. Can't hit anything closer than 60 m.",
    specials: ["6-rocket salvos, 7 m blasts", "Longest reach of any ground unit", "Reloads free inside the zone"],
  },
  tank: {
    role: "Main Battle Tank",
    transport: "Ground convoy",
    vehicle: "ground",
    structDmg: "Light (120 mm HE)",
    desc: "Heavily armored tank with a coax machine gun and a 120 mm main gun that blows apart packed crowds. Patrols roads, kites infected, and drives home to rearm.",
    specials: ["3,000 HP armor: shrugs off small crowds", "120 mm HE: 1,800 dmg in a 5 m blast", "Takes strike orders"],
  },
  apache: {
    role: "Attack Helicopter",
    transport: "Flies in",
    vehicle: "ground",
    structDmg: "None",
    desc: "Flies over everything, out of reach. A 30 mm chain gun and Hydra rockets hunt infected within 160 m of its post; flies home to rearm when dry.",
    specials: ["Takes off from inside a safe zone", "Rockets: 500 dmg, small blasts", "Takes strike orders anywhere on the map"],
  },
  reaper: {
    role: "Armed Drone",
    transport: "Flies in",
    vehicle: "ground",
    structDmg: "Light",
    desc: "Loiters high over a wide patrol area and fires Hellfire missiles at the densest pack of infected, then flies home to rearm.",
    specials: ["8 Hellfires, 1,200 dmg in 5 m", "Widest patrol area of any unit (260 m)", "Takes strike orders anywhere on the map"],
  },
  para: {
    role: "Airborne Quick-Reaction Squad",
    transport: "C-130J Hercules parachute drop",
    vehicle: "c130_para",
    structDmg: "None",
    desc: "Five elite airborne soldiers dropped by parachute anywhere on the map in 3 s: better shots and tougher than Troops, with a grenadier whose M320 bursts packs of infected. They fight autonomously until out of ammo, then evacuate to the Safe Zone. Infected that reach them bite, and a bitten soldier turns.",
    specials: ["Deployed via the Paratroopers ability", "Grenadier: M320, area damage, limited rounds", "Can be resupplied in the field by Supply Drops or Supply Depots"],
  },
  police: {
    role: "Precinct Tactical Response Unit",
    transport: "Dispatched from Precinct",
    vehicle: "ground",
    structDmg: "None",
    desc: "Autonomous mobile squad dispatched from a Precinct support building. Prioritizes infected chasing civilians and returns to the zone to reload.",
    specials: ["Up to 2 squads active per Precinct", "Respawns automatically every 35 s if lost"],
  },
  militia: {
    role: "Armory Defense Detail",
    transport: "Dispatched from Armory / APC",
    vehicle: "ground",
    structDmg: "None",
    desc: "Local defense squad dispatched by an Armory or dismounted from an APC. Defaults to targeting infected clawing at your walls and gates.",
    specials: ["Up to 2 squads per Armory + 1 dismount per APC", "Reinforces nearby indoor barricades"],
  },
};

export interface SupportInfoSpec {
  role: string;
  transport: string;
  effect: string;
  specials: string[];
}
export const SUPPORT_INFO: Record<SupportKind, SupportInfoSpec> = {
  evac: {
    role: "Helipad or Landing Zone · Civilian Airlift",
    transport: "CH-47 Chinook modular lift",
    effect: "Lifts up to 80 people out every 12 s · $24,000 per person",
    specials: ["Evacuated people are saved for good: this is your score", "People inside the zone queue toward the nearest pad", "A lift waves off if 8+ infected are near the pad"],
  },
  budget: {
    role: "Logistics & Procurement Hub",
    transport: "CH-47 Chinook modular lift",
    effect: "-20% cost on all units and support buildings within 100 m",
    specials: ["Payback in just 4-5 nearby unit placements", "Must be placed on a building inside a Safe Zone"],
  },
  repair: {
    role: "Field Engineering Depot",
    transport: "CH-47 Chinook modular lift",
    effect: "+30 HP/s to walls & gates · +25 HP/s to mobile units within 90 m",
    specials: ["Keeps front-line barricades and APCs alive under heavy siege", "25% cheaper during Crumbling Barricades mutator"],
  },
  radio: {
    role: "C4ISR Communications Array",
    transport: "CH-47 Chinook modular lift",
    effect: "+40% firing range for all combat units within 130 m",
    specials: ["Stacks multiplicatively with skyscraper rooftop elevation", "Turns Snipers and Howitzers into map-wide overwatch"],
  },
  supply: {
    role: "Zone Ammunition Store",
    transport: "CH-47 Chinook modular lift",
    effect: "The zone's store point: Chinook restocks land here · +2 engineers · engineer trips from here 30% faster",
    specials: ["One per zone is enough: the store moves to the next Depot, Evac Point or the zone's middle if it goes", "Essential during the Supply Shortage mutator"],
  },
  command: {
    role: "Tactical Fire-Direction Center",
    transport: "CH-47 Chinook modular lift",
    effect: "+30% firing rate · +25% mobile patrol leash within 100 m",
    specials: ["Directly boosts DPS of all garrisons, snipers, turrets and artillery in range"],
  },
  police: {
    role: "Tactical Precinct",
    transport: "CH-47 Chinook modular lift",
    effect: "Spawns up to 2 autonomous Police Squads (35 s replacement)",
    specials: ["Squads roam roads to rescue fleeing civilians and return to reload"],
  },
  militia: {
    role: "Civil Defense Armory",
    transport: "CH-47 Chinook modular lift",
    effect: "Spawns up to 2 Militia Squads · -50% indoor bite chance within 90 m",
    specials: ["Militia prioritize wall-biting infected; protects Safe Zone interior"],
  },
};

/** What a unit shoots first. Click a unit (Move map tool) to switch. */
export type TargetMode = "near" | "wall" | "civ";
export const TARGET_MODES: TargetMode[] = ["near", "wall", "civ"];
export const TARGET_LABEL: Record<TargetMode, string> = { near: "nearest", wall: "closest to the walls", civ: "chasing civilians" };

/** Money for the screen: $1.2B, $24.5M, $850k, $900. */
export function money(v: number) {
  const a = Math.abs(v), sg = v < 0 ? "-" : "";
  if (a >= 1e9) return `${sg}$${(a / 1e9).toFixed(a >= 1e10 ? 1 : 2)}B`;
  if (a >= 1e6) return `${sg}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`;
  if (a >= 1e3) return `${sg}$${Math.round(a / 1e3)}k`;
  return `${sg}$${Math.round(a)}`;
}
/** Property value per building cell per floor (4 m^2 x ~$2,500/m^2): what the damage bill counts. */
export let BUILDING_CELL_FLOOR_VALUE = 10_000;
export let BILLION = 1_000_000_000;

// ---- TUNABLE (generated by tools/gen-tunables.ts; do not edit by hand) ----
/** Every plain number above, by name, for mods: [read, write]. */
export const TUNABLE: Record<string, [() => number, (v: number) => void]> = {
  CELL_M: [() => CELL_M, v => { CELL_M = v; }],
  MAP_W: [() => MAP_W, v => { MAP_W = v; }],
  MAP_H: [() => MAP_H, v => { MAP_H = v; }],
  REAL_MAP_W: [() => REAL_MAP_W, v => { REAL_MAP_W = v; }],
  REAL_MAP_H: [() => REAL_MAP_H, v => { REAL_MAP_H = v; }],
  TICK_HZ: [() => TICK_HZ, v => { TICK_HZ = v; }],
  HIGHWAY_SPEED_MUL: [() => HIGHWAY_SPEED_MUL, v => { HIGHWAY_SPEED_MUL = v; }],
  RAIL_SPEED_MUL: [() => RAIL_SPEED_MUL, v => { RAIL_SPEED_MUL = v; }],
  TRAIN_EVERY_S: [() => TRAIN_EVERY_S, v => { TRAIN_EVERY_S = v; }],
  TRAIN_FIRST_S: [() => TRAIN_FIRST_S, v => { TRAIN_FIRST_S = v; }],
  TRAIN_SPEED: [() => TRAIN_SPEED, v => { TRAIN_SPEED = v; }],
  TRAIN_CRUSH_DMG: [() => TRAIN_CRUSH_DMG, v => { TRAIN_CRUSH_DMG = v; }],
  TRAIN_BOARD_RADIUS: [() => TRAIN_BOARD_RADIUS, v => { TRAIN_BOARD_RADIUS = v; }],
  TRAIN_CAPACITY: [() => TRAIN_CAPACITY, v => { TRAIN_CAPACITY = v; }],
  TRAIN_BONUS_PER_CIV: [() => TRAIN_BONUS_PER_CIV, v => { TRAIN_BONUS_PER_CIV = v; }],
  CIVILIANS: [() => CIVILIANS, v => { CIVILIANS = v; }],
  OUTBREAK_SITES: [() => OUTBREAK_SITES, v => { OUTBREAK_SITES = v; }],
  INFECTED_PER_SITE: [() => INFECTED_PER_SITE, v => { INFECTED_PER_SITE = v; }],
  OUTBREAK_MIN_ZONE_DIST: [() => OUTBREAK_MIN_ZONE_DIST, v => { OUTBREAK_MIN_ZONE_DIST = v; }],
  WARNING_S: [() => WARNING_S, v => { WARNING_S = v; }],
  WAVE_BASE: [() => WAVE_BASE, v => { WAVE_BASE = v; }],
  WAVE_WARN_S: [() => WAVE_WARN_S, v => { WAVE_WARN_S = v; }],
  WAVE_MARCH_S: [() => WAVE_MARCH_S, v => { WAVE_MARCH_S = v; }],
  HORDE_SIZE_POW: [() => HORDE_SIZE_POW, v => { HORDE_SIZE_POW = v; }],
  HORDE_SIZE_JITTER: [() => HORDE_SIZE_JITTER, v => { HORDE_SIZE_JITTER = v; }],
  HORDE_BIG_CHANCE: [() => HORDE_BIG_CHANCE, v => { HORDE_BIG_CHANCE = v; }],
  HORDE_BIG_MUL: [() => HORDE_BIG_MUL, v => { HORDE_BIG_MUL = v; }],
  HORDE_ROUTE_HEAT: [() => HORDE_ROUTE_HEAT, v => { HORDE_ROUTE_HEAT = v; }],
  EVAC_COST_MUL: [() => EVAC_COST_MUL, v => { EVAC_COST_MUL = v; }],
  ZONE_EMPTY_ASK_S: [() => ZONE_EMPTY_ASK_S, v => { ZONE_EMPTY_ASK_S = v; }],
  END_NAMED: [() => END_NAMED, v => { END_NAMED = v; }],
  EVAC_PAR_S: [() => EVAC_PAR_S, v => { EVAC_PAR_S = v; }],
  SCORE_W_SAVED: [() => SCORE_W_SAVED, v => { SCORE_W_SAVED = v; }],
  SCORE_W_SPEED: [() => SCORE_W_SPEED, v => { SCORE_W_SPEED = v; }],
  SCORE_W_CITY: [() => SCORE_W_CITY, v => { SCORE_W_CITY = v; }],
  SCORE_W_KILLS: [() => SCORE_W_KILLS, v => { SCORE_W_KILLS = v; }],
  MEDAL_MIN_SAVED_PCT: [() => MEDAL_MIN_SAVED_PCT, v => { MEDAL_MIN_SAVED_PCT = v; }],
  ROUND_STRAGGLERS_PCT: [() => ROUND_STRAGGLERS_PCT, v => { ROUND_STRAGGLERS_PCT = v; }],
  ROUND_STALL_S: [() => ROUND_STALL_S, v => { ROUND_STALL_S = v; }],
  MAYHEM_DAMAGE_PER_POINT: [() => MAYHEM_DAMAGE_PER_POINT, v => { MAYHEM_DAMAGE_PER_POINT = v; }],
  MAYHEM_XP_PER_KILL: [() => MAYHEM_XP_PER_KILL, v => { MAYHEM_XP_PER_KILL = v; }],
  INTACT_BONUS_PCT: [() => INTACT_BONUS_PCT, v => { INTACT_BONUS_PCT = v; }],
  SCORCHED_BONUS_PCT: [() => SCORCHED_BONUS_PCT, v => { SCORCHED_BONUS_PCT = v; }],
  BONUS_XP: [() => BONUS_XP, v => { BONUS_XP = v; }],
  EVAC_EVERY_S: [() => EVAC_EVERY_S, v => { EVAC_EVERY_S = v; }],
  EVAC_CAP: [() => EVAC_CAP, v => { EVAC_CAP = v; }],
  EVAC_PAY: [() => EVAC_PAY, v => { EVAC_PAY = v; }],
  EVAC_ABORT_INF: [() => EVAC_ABORT_INF, v => { EVAC_ABORT_INF = v; }],
  SOUND_NEAR_ZOOM: [() => SOUND_NEAR_ZOOM, v => { SOUND_NEAR_ZOOM = v; }],
  EVAC_WALK_MUL: [() => EVAC_WALK_MUL, v => { EVAC_WALK_MUL = v; }],
  MILL_MAX_DENS: [() => MILL_MAX_DENS, v => { MILL_MAX_DENS = v; }],
  SETTLE_DENS: [() => SETTLE_DENS, v => { SETTLE_DENS = v; }],
  WAIT_RHO: [() => WAIT_RHO, v => { WAIT_RHO = v; }],
  EVAC_LOAD_EVERY_S: [() => EVAC_LOAD_EVERY_S, v => { EVAC_LOAD_EVERY_S = v; }],
  EVAC_STICK: [() => EVAC_STICK, v => { EVAC_STICK = v; }],
  EVAC_GATHER_D: [() => EVAC_GATHER_D, v => { EVAC_GATHER_D = v; }],
  EVAC_LOAD_CELLS: [() => EVAC_LOAD_CELLS, v => { EVAC_LOAD_CELLS = v; }],
  EVAC_LOAD_R: [() => EVAC_LOAD_R, v => { EVAC_LOAD_R = v; }],
  EVAC_LOAD_MAX: [() => EVAC_LOAD_MAX, v => { EVAC_LOAD_MAX = v; }],
  EVAC_SEED_D: [() => EVAC_SEED_D, v => { EVAC_SEED_D = v; }],
  AGENT_RESERVE: [() => AGENT_RESERVE, v => { AGENT_RESERVE = v; }],
  CIV_SPEED: [() => CIV_SPEED, v => { CIV_SPEED = v; }],
  CIV_SPRINT: [() => CIV_SPRINT, v => { CIV_SPRINT = v; }],
  CLOCK_MUL: [() => CLOCK_MUL, v => { CLOCK_MUL = v; }],
  PEOPLE_EV_CAP: [() => PEOPLE_EV_CAP, v => { PEOPLE_EV_CAP = v; }],
  DISTRICT_CELLS: [() => DISTRICT_CELLS, v => { DISTRICT_CELLS = v; }],
  DISTRICT_FIELDS_MAX: [() => DISTRICT_FIELDS_MAX, v => { DISTRICT_FIELDS_MAX = v; }],
  HOME_FIELDS_MAX: [() => HOME_FIELDS_MAX, v => { HOME_FIELDS_MAX = v; }],
  DEPART_SPREAD_S: [() => DEPART_SPREAD_S, v => { DEPART_SPREAD_S = v; }],
  GATHER_WAIT_S: [() => GATHER_WAIT_S, v => { GATHER_WAIT_S = v; }],
  ABANDON_FEAR: [() => ABANDON_FEAR, v => { ABANDON_FEAR = v; }],
  HOME_REACHED_CELLS: [() => HOME_REACHED_CELLS, v => { HOME_REACHED_CELLS = v; }],
  REFUSE_P: [() => REFUSE_P, v => { REFUSE_P = v; }],
  REFUSE_P_ELDER: [() => REFUSE_P_ELDER, v => { REFUSE_P_ELDER = v; }],
  REFUSE_BLUFF_P: [() => REFUSE_BLUFF_P, v => { REFUSE_BLUFF_P = v; }],
  REFUSE_BREAK_PER_S: [() => REFUSE_BREAK_PER_S, v => { REFUSE_BREAK_PER_S = v; }],
  TEEN_SOLO_P: [() => TEEN_SOLO_P, v => { TEEN_SOLO_P = v; }],
  GUARD_FAMILY_R: [() => GUARD_FAMILY_R, v => { GUARD_FAMILY_R = v; }],
  GRIEF_SIGHT_R: [() => GRIEF_SIGHT_R, v => { GRIEF_SIGHT_R = v; }],
  GRIEF_P: [() => GRIEF_P, v => { GRIEF_P = v; }],
  GRIEF_FREEZE_SHARE: [() => GRIEF_FREEZE_SHARE, v => { GRIEF_FREEZE_SHARE = v; }],
  GRIEF_GO_BACK_SHARE: [() => GRIEF_GO_BACK_SHARE, v => { GRIEF_GO_BACK_SHARE = v; }],
  GRIEF_FREEZE_S_MIN: [() => GRIEF_FREEZE_S_MIN, v => { GRIEF_FREEZE_S_MIN = v; }],
  GRIEF_FREEZE_S_MAX: [() => GRIEF_FREEZE_S_MAX, v => { GRIEF_FREEZE_S_MAX = v; }],
  GO_BACK_S: [() => GO_BACK_S, v => { GO_BACK_S = v; }],
  PERSUADE_R: [() => PERSUADE_R, v => { PERSUADE_R = v; }],
  PERSUADE_S: [() => PERSUADE_S, v => { PERSUADE_S = v; }],
  REFUSED_W: [() => REFUSED_W, v => { REFUSED_W = v; }],
  REFUSER_LOST_W: [() => REFUSER_LOST_W, v => { REFUSER_LOST_W = v; }],
  CLASS_READY_S: [() => CLASS_READY_S, v => { CLASS_READY_S = v; }],
  WALK_SPREAD: [() => WALK_SPREAD, v => { WALK_SPREAD = v; }],
  CROWD_TAU: [() => CROWD_TAU, v => { CROWD_TAU = v; }],
  PANIC_TAU: [() => PANIC_TAU, v => { PANIC_TAU = v; }],
  BODY_R: [() => BODY_R, v => { BODY_R = v; }],
  PANIC_BODY_R: [() => PANIC_BODY_R, v => { PANIC_BODY_R = v; }],
  TTC_K: [() => TTC_K, v => { TTC_K = v; }],
  TTC_FOLLOW: [() => TTC_FOLLOW, v => { TTC_FOLLOW = v; }],
  SPEED_RHO_CELL: [() => SPEED_RHO_CELL, v => { SPEED_RHO_CELL = v; }],
  TTC_T0: [() => TTC_T0, v => { TTC_T0 = v; }],
  SPACE_A: [() => SPACE_A, v => { SPACE_A = v; }],
  SPACE_B: [() => SPACE_B, v => { SPACE_B = v; }],
  CROWD_PRESS: [() => CROWD_PRESS, v => { CROWD_PRESS = v; }],
  PRESS_DENS: [() => PRESS_DENS, v => { PRESS_DENS = v; }],
  WALL_A: [() => WALL_A, v => { WALL_A = v; }],
  WALL_RANGE: [() => WALL_RANGE, v => { WALL_RANGE = v; }],
  WALL_MIN: [() => WALL_MIN, v => { WALL_MIN = v; }],
  RHO_MAX: [() => RHO_MAX, v => { RHO_MAX = v; }],
  RHO_GAMMA: [() => RHO_GAMMA, v => { RHO_GAMMA = v; }],
  PANIC_RHO_MAX: [() => PANIC_RHO_MAX, v => { PANIC_RHO_MAX = v; }],
  AIM_SWAY: [() => AIM_SWAY, v => { AIM_SWAY = v; }],
  EVAC_HURRY_OUT: [() => EVAC_HURRY_OUT, v => { EVAC_HURRY_OUT = v; }],
  EVAC_HURRY: [() => EVAC_HURRY, v => { EVAC_HURRY = v; }],
  EVAC_URGENCY: [() => EVAC_URGENCY, v => { EVAC_URGENCY = v; }],
  FEAR_RISE: [() => FEAR_RISE, v => { FEAR_RISE = v; }],
  FEAR_FADE_S: [() => FEAR_FADE_S, v => { FEAR_FADE_S = v; }],
  FEAR_SPREAD: [() => FEAR_SPREAD, v => { FEAR_SPREAD = v; }],
  FEAR_GRID_HALF: [() => FEAR_GRID_HALF, v => { FEAR_GRID_HALF = v; }],
  HERD_MAX: [() => HERD_MAX, v => { HERD_MAX = v; }],
  PANIC_ODD_RATE: [() => PANIC_ODD_RATE, v => { PANIC_ODD_RATE = v; }],
  PANIC_CLOG: [() => PANIC_CLOG, v => { PANIC_CLOG = v; }],
  CLOG_RHO: [() => CLOG_RHO, v => { CLOG_RHO = v; }],
  CRUSH_RHO: [() => CRUSH_RHO, v => { CRUSH_RHO = v; }],
  CRUSH_S: [() => CRUSH_S, v => { CRUSH_S = v; }],
  DOWN_S: [() => DOWN_S, v => { DOWN_S = v; }],
  SHOVE: [() => SHOVE, v => { SHOVE = v; }],
  NOISE_HALF: [() => NOISE_HALF, v => { NOISE_HALF = v; }],
  NOISE_MIN: [() => NOISE_MIN, v => { NOISE_MIN = v; }],
  INF_LOD: [() => INF_LOD, v => { INF_LOD = v; }],
  INF_LOD_2: [() => INF_LOD_2, v => { INF_LOD_2 = v; }],
  INF_LOD_4: [() => INF_LOD_4, v => { INF_LOD_4 = v; }],
  SLICED_STEP: [() => SLICED_STEP, v => { SLICED_STEP = v; }],
  INF_LOD_NEAR: [() => INF_LOD_NEAR, v => { INF_LOD_NEAR = v; }],
  NOISE_STRAGGLER: [() => NOISE_STRAGGLER, v => { NOISE_STRAGGLER = v; }],
  FAMILY_PCT: [() => FAMILY_PCT, v => { FAMILY_PCT = v; }],
  HOUSEHOLD_SHARE: [() => HOUSEHOLD_SHARE, v => { HOUSEHOLD_SHARE = v; }],
  VENUE_CROWD_MIN: [() => VENUE_CROWD_MIN, v => { VENUE_CROWD_MIN = v; }],
  VENUE_CROWD_MAX: [() => VENUE_CROWD_MAX, v => { VENUE_CROWD_MAX = v; }],
  GROUP_WAIT_MUL: [() => GROUP_WAIT_MUL, v => { GROUP_WAIT_MUL = v; }],
  GROUP_COHESION_FEAR: [() => GROUP_COHESION_FEAR, v => { GROUP_COHESION_FEAR = v; }],
  CIV_ARMED_BASE: [() => CIV_ARMED_BASE, v => { CIV_ARMED_BASE = v; }],
  CIV_HOUSEHOLD_GUN_BONUS: [() => CIV_HOUSEHOLD_GUN_BONUS, v => { CIV_HOUSEHOLD_GUN_BONUS = v; }],
  MILITIA_FAMILY_PCT: [() => MILITIA_FAMILY_PCT, v => { MILITIA_FAMILY_PCT = v; }],
  CIV_SHOOT_SLOW: [() => CIV_SHOOT_SLOW, v => { CIV_SHOOT_SLOW = v; }],
  CIV_SHOOT_PAUSE_S: [() => CIV_SHOOT_PAUSE_S, v => { CIV_SHOOT_PAUSE_S = v; }],
  CIV_FEAR_AIM_PENALTY: [() => CIV_FEAR_AIM_PENALTY, v => { CIV_FEAR_AIM_PENALTY = v; }],
  CIV_FF_CHANCE: [() => CIV_FF_CHANCE, v => { CIV_FF_CHANCE = v; }],
  INF_SPEED: [() => INF_SPEED, v => { INF_SPEED = v; }],
  SHAMBLER_MUL: [() => SHAMBLER_MUL, v => { SHAMBLER_MUL = v; }],
  RUNNER_MUL: [() => RUNNER_MUL, v => { RUNNER_MUL = v; }],
  INF_WALL_PUSH: [() => INF_WALL_PUSH, v => { INF_WALL_PUSH = v; }],
  INF_WANDER: [() => INF_WANDER, v => { INF_WANDER = v; }],
  INF_WANDER_BACK: [() => INF_WANDER_BACK, v => { INF_WANDER_BACK = v; }],
  INF_SPEED_GROWTH: [() => INF_SPEED_GROWTH, v => { INF_SPEED_GROWTH = v; }],
  INF_HP: [() => INF_HP, v => { INF_HP = v; }],
  INF_HP_GROWTH: [() => INF_HP_GROWTH, v => { INF_HP_GROWTH = v; }],
  CIV_JAM_DENS: [() => CIV_JAM_DENS, v => { CIV_JAM_DENS = v; }],
  GATE_CLEAR_DEPTH: [() => GATE_CLEAR_DEPTH, v => { GATE_CLEAR_DEPTH = v; }],
  GRAIN_PUSH: [() => GRAIN_PUSH, v => { GRAIN_PUSH = v; }],
  INF_LUNGE_MUL: [() => INF_LUNGE_MUL, v => { INF_LUNGE_MUL = v; }],
  KITE_R: [() => KITE_R, v => { KITE_R = v; }],
  INF_SENSE: [() => INF_SENSE, v => { INF_SENSE = v; }],
  CIV_SENSE: [() => CIV_SENSE, v => { CIV_SENSE = v; }],
  BITE_RANGE: [() => BITE_RANGE, v => { BITE_RANGE = v; }],
  BITE_CHANCE: [() => BITE_CHANCE, v => { BITE_CHANCE = v; }],
  SAFE_BITE_MUL: [() => SAFE_BITE_MUL, v => { SAFE_BITE_MUL = v; }],
  WALL_DPS: [() => WALL_DPS, v => { WALL_DPS = v; }],
  WALL_MAX_ATTACKERS: [() => WALL_MAX_ATTACKERS, v => { WALL_MAX_ATTACKERS = v; }],
  WALL_HP: [() => WALL_HP, v => { WALL_HP = v; }],
  START_BUDGET: [() => START_BUDGET, v => { START_BUDGET = v; }],
  START_BUDGET_MUL: [() => START_BUDGET_MUL, v => { START_BUDGET_MUL = v; }],
  ZONE_BASE_COST: [() => ZONE_BASE_COST, v => { ZONE_BASE_COST = v; }],
  ZONE_COST_PER_CELL: [() => ZONE_COST_PER_CELL, v => { ZONE_COST_PER_CELL = v; }],
  EXTRA_ZONE_BASE: [() => EXTRA_ZONE_BASE, v => { EXTRA_ZONE_BASE = v; }],
  EXTRA_ZONE_PER_CELL: [() => EXTRA_ZONE_PER_CELL, v => { EXTRA_ZONE_PER_CELL = v; }],
  INCOME_EVERY_S: [() => INCOME_EVERY_S, v => { INCOME_EVERY_S = v; }],
  INCOME_PER_SAFE: [() => INCOME_PER_SAFE, v => { INCOME_PER_SAFE = v; }],
  KILL_BOUNTY: [() => KILL_BOUNTY, v => { KILL_BOUNTY = v; }],
  UNDER_BUDGET_PCT: [() => UNDER_BUDGET_PCT, v => { UNDER_BUDGET_PCT = v; }],
  PING_CELL: [() => PING_CELL, v => { PING_CELL = v; }],
  PING_GAP_S: [() => PING_GAP_S, v => { PING_GAP_S = v; }],
  PING_LIFE_S: [() => PING_LIFE_S, v => { PING_LIFE_S = v; }],
  SQUAD_GARRISON: [() => SQUAD_GARRISON, v => { SQUAD_GARRISON = v; }],
  SQUAD_SNIPER: [() => SQUAD_SNIPER, v => { SQUAD_SNIPER = v; }],
  SQUAD_PARA: [() => SQUAD_PARA, v => { SQUAD_PARA = v; }],
  GREN_DMG: [() => GREN_DMG, v => { GREN_DMG = v; }],
  GREN_SPLASH: [() => GREN_SPLASH, v => { GREN_SPLASH = v; }],
  GREN_MAX_HITS: [() => GREN_MAX_HITS, v => { GREN_MAX_HITS = v; }],
  GREN_EVERY_S: [() => GREN_EVERY_S, v => { GREN_EVERY_S = v; }],
  GREN_AMMO: [() => GREN_AMMO, v => { GREN_AMMO = v; }],
  GREN_MIN_PACK: [() => GREN_MIN_PACK, v => { GREN_MIN_PACK = v; }],
  SQUAD_POLICE: [() => SQUAD_POLICE, v => { SQUAD_POLICE = v; }],
  SQUAD_MILITIA: [() => SQUAD_MILITIA, v => { SQUAD_MILITIA = v; }],
  BUILDING_MAX_CELLS: [() => BUILDING_MAX_CELLS, v => { BUILDING_MAX_CELLS = v; }],
  FORT_SPACING: [() => FORT_SPACING, v => { FORT_SPACING = v; }],
  SQUAD_SPREAD: [() => SQUAD_SPREAD, v => { SQUAD_SPREAD = v; }],
  SPOTTER_RATE: [() => SPOTTER_RATE, v => { SPOTTER_RATE = v; }],
  SPOTTER_DMG: [() => SPOTTER_DMG, v => { SPOTTER_DMG = v; }],
  SOLDIER_BITE_MUL: [() => SOLDIER_BITE_MUL, v => { SOLDIER_BITE_MUL = v; }],
  GARRISON_FIRE_MUL: [() => GARRISON_FIRE_MUL, v => { GARRISON_FIRE_MUL = v; }],
  FORTIFY_S: [() => FORTIFY_S, v => { FORTIFY_S = v; }],
  DISMOUNT_S: [() => DISMOUNT_S, v => { DISMOUNT_S = v; }],
  REPAIR_MAX: [() => REPAIR_MAX, v => { REPAIR_MAX = v; }],
  SOLDIER_HP: [() => SOLDIER_HP, v => { SOLDIER_HP = v; }],
  EXTRACT_MUL: [() => EXTRACT_MUL, v => { EXTRACT_MUL = v; }],
  TROOPS_EXTRACT_S: [() => TROOPS_EXTRACT_S, v => { TROOPS_EXTRACT_S = v; }],
  CRUSH_SLOW_S: [() => CRUSH_SLOW_S, v => { CRUSH_SLOW_S = v; }],
  VEH_A: [() => VEH_A, v => { VEH_A = v; }],
  VEH_CLEAR: [() => VEH_CLEAR, v => { VEH_CLEAR = v; }],
  VEH_AHEAD: [() => VEH_AHEAD, v => { VEH_AHEAD = v; }],
  CRUSH_YIELD_MUL: [() => CRUSH_YIELD_MUL, v => { CRUSH_YIELD_MUL = v; }],
  CRUSH_CROWD_N: [() => CRUSH_CROWD_N, v => { CRUSH_CROWD_N = v; }],
  VEH_NUDGE: [() => VEH_NUDGE, v => { VEH_NUDGE = v; }],
  VEH_SLOW: [() => VEH_SLOW, v => { VEH_SLOW = v; }],
  LEVEL_M: [() => LEVEL_M, v => { LEVEL_M = v; }],
  ROOF_BONUS_MAX_LV: [() => ROOF_BONUS_MAX_LV, v => { ROOF_BONUS_MAX_LV = v; }],
  EYE_M: [() => EYE_M, v => { EYE_M = v; }],
  TARGET_M: [() => TARGET_M, v => { TARGET_M = v; }],
  INF_KNOW_D: [() => INF_KNOW_D, v => { INF_KNOW_D = v; }],
  SQUEEZE_COST: [() => SQUEEZE_COST, v => { SQUEEZE_COST = v; }],
  MOBILE_HURT_DPS: [() => MOBILE_HURT_DPS, v => { MOBILE_HURT_DPS = v; }],
  GATE_HP: [() => GATE_HP, v => { GATE_HP = v; }],
  GATE_CLOSE_S: [() => GATE_CLOSE_S, v => { GATE_CLOSE_S = v; }],
  GATE_OPEN_S: [() => GATE_OPEN_S, v => { GATE_OPEN_S = v; }],
  MILITIA_MAX: [() => MILITIA_MAX, v => { MILITIA_MAX = v; }],
  BUDGET_DISCOUNT: [() => BUDGET_DISCOUNT, v => { BUDGET_DISCOUNT = v; }],
  REPAIR_WALL_HPS: [() => REPAIR_WALL_HPS, v => { REPAIR_WALL_HPS = v; }],
  REPAIR_UNIT_HPS: [() => REPAIR_UNIT_HPS, v => { REPAIR_UNIT_HPS = v; }],
  RADIO_RANGE_MUL: [() => RADIO_RANGE_MUL, v => { RADIO_RANGE_MUL = v; }],
  SUPPLY_AMMO_RATE: [() => SUPPLY_AMMO_RATE, v => { SUPPLY_AMMO_RATE = v; }],
  CRATE_SMALL: [() => CRATE_SMALL, v => { CRATE_SMALL = v; }],
  CRATE_VEHICLE: [() => CRATE_VEHICLE, v => { CRATE_VEHICLE = v; }],
  CRATE_PRICE_SMALL: [() => CRATE_PRICE_SMALL, v => { CRATE_PRICE_SMALL = v; }],
  CRATE_PRICE_VEHICLE: [() => CRATE_PRICE_VEHICLE, v => { CRATE_PRICE_VEHICLE = v; }],
  CRATE_PRICE_SHELLS: [() => CRATE_PRICE_SHELLS, v => { CRATE_PRICE_SHELLS = v; }],
  CRATE_PRICE_ROCKETS: [() => CRATE_PRICE_ROCKETS, v => { CRATE_PRICE_ROCKETS = v; }],
  ENGINEERS_FREE: [() => ENGINEERS_FREE, v => { ENGINEERS_FREE = v; }],
  ENGINEERS_DEPOT: [() => ENGINEERS_DEPOT, v => { ENGINEERS_DEPOT = v; }],
  ENGINEERS_MAX: [() => ENGINEERS_MAX, v => { ENGINEERS_MAX = v; }],
  ENGINEER_PRICE: [() => ENGINEER_PRICE, v => { ENGINEER_PRICE = v; }],
  ENGINEER_SPEED: [() => ENGINEER_SPEED, v => { ENGINEER_SPEED = v; }],
  ENGINEER_CLIMB_S: [() => ENGINEER_CLIMB_S, v => { ENGINEER_CLIMB_S = v; }],
  ENGINEER_LEASH: [() => ENGINEER_LEASH, v => { ENGINEER_LEASH = v; }],
  ENGINEER_REPAIR_HPS: [() => ENGINEER_REPAIR_HPS, v => { ENGINEER_REPAIR_HPS = v; }],
  ENGINEER_RADIO_MUL: [() => ENGINEER_RADIO_MUL, v => { ENGINEER_RADIO_MUL = v; }],
  ENGINEER_NOPATH_S: [() => ENGINEER_NOPATH_S, v => { ENGINEER_NOPATH_S = v; }],
  EVENT_FIRST_S: [() => EVENT_FIRST_S, v => { EVENT_FIRST_S = v; }],
  EVENT_FIRST_MAX_S: [() => EVENT_FIRST_MAX_S, v => { EVENT_FIRST_MAX_S = v; }],
  EVENT_GAP_S: [() => EVENT_GAP_S, v => { EVENT_GAP_S = v; }],
  EVENT_GAP_MAX_S: [() => EVENT_GAP_MAX_S, v => { EVENT_GAP_MAX_S = v; }],
  EVENTS_MAX: [() => EVENTS_MAX, v => { EVENTS_MAX = v; }],
  EVENT_VIP_S: [() => EVENT_VIP_S, v => { EVENT_VIP_S = v; }],
  EVENT_CLASS_S: [() => EVENT_CLASS_S, v => { EVENT_CLASS_S = v; }],
  EVENT_SCI_S: [() => EVENT_SCI_S, v => { EVENT_SCI_S = v; }],
  EVENT_REACH_R: [() => EVENT_REACH_R, v => { EVENT_REACH_R = v; }],
  EVENT_FAR_MAX: [() => EVENT_FAR_MAX, v => { EVENT_FAR_MAX = v; }],
  EVENT_SCORE: [() => EVENT_SCORE, v => { EVENT_SCORE = v; }],
  EVENT_FAIL_SCORE: [() => EVENT_FAIL_SCORE, v => { EVENT_FAIL_SCORE = v; }],
  EVENT_CASH: [() => EVENT_CASH, v => { EVENT_CASH = v; }],
  EVENT_XP: [() => EVENT_XP, v => { EVENT_XP = v; }],
  EVENT_SIEGE_R: [() => EVENT_SIEGE_R, v => { EVENT_SIEGE_R = v; }],
  EVENT_SIEGE_N: [() => EVENT_SIEGE_N, v => { EVENT_SIEGE_N = v; }],
  EVENT_SIEGE_S: [() => EVENT_SIEGE_S, v => { EVENT_SIEGE_S = v; }],
  ENGINEER_RELOAD_FRAC: [() => ENGINEER_RELOAD_FRAC, v => { ENGINEER_RELOAD_FRAC = v; }],
  ENGINEER_STAIRS_S: [() => ENGINEER_STAIRS_S, v => { ENGINEER_STAIRS_S = v; }],
  AUTO_RESTOCK_FRAC: [() => AUTO_RESTOCK_FRAC, v => { AUTO_RESTOCK_FRAC = v; }],
  AUTO_CRATES: [() => AUTO_CRATES, v => { AUTO_CRATES = v; }],
  CHINOOK_ETA_MIN: [() => CHINOOK_ETA_MIN, v => { CHINOOK_ETA_MIN = v; }],
  CHINOOK_ETA_MAX: [() => CHINOOK_ETA_MAX, v => { CHINOOK_ETA_MAX = v; }],
  CHINOOK_RETRY_S: [() => CHINOOK_RETRY_S, v => { CHINOOK_RETRY_S = v; }],
  DEPOT_TRIP_MUL: [() => DEPOT_TRIP_MUL, v => { DEPOT_TRIP_MUL = v; }],
  REPAIR_YARD_MUL: [() => REPAIR_YARD_MUL, v => { REPAIR_YARD_MUL = v; }],
  BASIC_LOAD_SMALL: [() => BASIC_LOAD_SMALL, v => { BASIC_LOAD_SMALL = v; }],
  BASIC_LOAD_VEHICLE: [() => BASIC_LOAD_VEHICLE, v => { BASIC_LOAD_VEHICLE = v; }],
  ENGINEER_CRATES: [() => ENGINEER_CRATES, v => { ENGINEER_CRATES = v; }],
  SUPPLY_RETRY_S: [() => SUPPLY_RETRY_S, v => { SUPPLY_RETRY_S = v; }],
  SUPPLY_WAIT_GATE_D: [() => SUPPLY_WAIT_GATE_D, v => { SUPPLY_WAIT_GATE_D = v; }],
  COMMAND_RATE_MUL: [() => COMMAND_RATE_MUL, v => { COMMAND_RATE_MUL = v; }],
  COMMAND_LEASH_MUL: [() => COMMAND_LEASH_MUL, v => { COMMAND_LEASH_MUL = v; }],
  POLICE_MAX_SQUADS: [() => POLICE_MAX_SQUADS, v => { POLICE_MAX_SQUADS = v; }],
  POLICE_SPAWN_S: [() => POLICE_SPAWN_S, v => { POLICE_SPAWN_S = v; }],
  MILITIA_MAX_SQUADS: [() => MILITIA_MAX_SQUADS, v => { MILITIA_MAX_SQUADS = v; }],
  MILITIA_SPAWN_S: [() => MILITIA_SPAWN_S, v => { MILITIA_SPAWN_S = v; }],
  MILITIA_BITE_MUL: [() => MILITIA_BITE_MUL, v => { MILITIA_BITE_MUL = v; }],
  SWIMMER_HP_MUL: [() => SWIMMER_HP_MUL, v => { SWIMMER_HP_MUL = v; }],
  SWIMMER_SPEED_LAND: [() => SWIMMER_SPEED_LAND, v => { SWIMMER_SPEED_LAND = v; }],
  SWIMMER_SPEED_WATER: [() => SWIMMER_SPEED_WATER, v => { SWIMMER_SPEED_WATER = v; }],
  SWIMMER_WAVE_START: [() => SWIMMER_WAVE_START, v => { SWIMMER_WAVE_START = v; }],
  SWIMMER_BASE_FRAC: [() => SWIMMER_BASE_FRAC, v => { SWIMMER_BASE_FRAC = v; }],
  SWIMMER_WAVE_GROWTH: [() => SWIMMER_WAVE_GROWTH, v => { SWIMMER_WAVE_GROWTH = v; }],
  SWIMMER_MAX_FRAC: [() => SWIMMER_MAX_FRAC, v => { SWIMMER_MAX_FRAC = v; }],
  BARRAGE_RADIUS: [() => BARRAGE_RADIUS, v => { BARRAGE_RADIUS = v; }],
  BARRAGE_SHELLS: [() => BARRAGE_SHELLS, v => { BARRAGE_SHELLS = v; }],
  BARRAGE_S: [() => BARRAGE_S, v => { BARRAGE_S = v; }],
  BARRAGE_SPLASH: [() => BARRAGE_SPLASH, v => { BARRAGE_SPLASH = v; }],
  BARRAGE_DMG: [() => BARRAGE_DMG, v => { BARRAGE_DMG = v; }],
  MOAB_RADIUS: [() => MOAB_RADIUS, v => { MOAB_RADIUS = v; }],
  MOAB_WALL_DMG: [() => MOAB_WALL_DMG, v => { MOAB_WALL_DMG = v; }],
  NUKE_RADIUS: [() => NUKE_RADIUS, v => { NUKE_RADIUS = v; }],
  FALLOUT_RADIUS: [() => FALLOUT_RADIUS, v => { FALLOUT_RADIUS = v; }],
  FALLOUT_S: [() => FALLOUT_S, v => { FALLOUT_S = v; }],
  FALLOUT_DPS: [() => FALLOUT_DPS, v => { FALLOUT_DPS = v; }],
  FALLOUT_CIV_P: [() => FALLOUT_CIV_P, v => { FALLOUT_CIV_P = v; }],
  NUKE_XP_PENALTY: [() => NUKE_XP_PENALTY, v => { NUKE_XP_PENALTY = v; }],
  A10_WIDTH: [() => A10_WIDTH, v => { A10_WIDTH = v; }],
  A10_DMG: [() => A10_DMG, v => { A10_DMG = v; }],
  A10_LEN: [() => A10_LEN, v => { A10_LEN = v; }],
  CLUSTER_RADIUS: [() => CLUSTER_RADIUS, v => { CLUSTER_RADIUS = v; }],
  CLUSTER_BOMBLETS: [() => CLUSTER_BOMBLETS, v => { CLUSTER_BOMBLETS = v; }],
  CLUSTER_SPLASH: [() => CLUSTER_SPLASH, v => { CLUSTER_SPLASH = v; }],
  CLUSTER_DMG: [() => CLUSTER_DMG, v => { CLUSTER_DMG = v; }],
  TOMAHAWK_RADIUS: [() => TOMAHAWK_RADIUS, v => { TOMAHAWK_RADIUS = v; }],
  PARA_LIVE_MAX: [() => PARA_LIVE_MAX, v => { PARA_LIVE_MAX = v; }],
  GUNSHIP_RADIUS: [() => GUNSHIP_RADIUS, v => { GUNSHIP_RADIUS = v; }],
  GUNSHIP_S: [() => GUNSHIP_S, v => { GUNSHIP_S = v; }],
  GUNSHIP_HOW_DMG: [() => GUNSHIP_HOW_DMG, v => { GUNSHIP_HOW_DMG = v; }],
  GUNSHIP_HOW_EVERY: [() => GUNSHIP_HOW_EVERY, v => { GUNSHIP_HOW_EVERY = v; }],
  GUNSHIP_HOW_SPLASH: [() => GUNSHIP_HOW_SPLASH, v => { GUNSHIP_HOW_SPLASH = v; }],
  G25_DMG: [() => G25_DMG, v => { G25_DMG = v; }],
  G25_RATE: [() => G25_RATE, v => { G25_RATE = v; }],
  G40_DMG: [() => G40_DMG, v => { G40_DMG = v; }],
  G40_RATE: [() => G40_RATE, v => { G40_RATE = v; }],
  G40_SPLASH: [() => G40_SPLASH, v => { G40_SPLASH = v; }],
  G105_MIN: [() => G105_MIN, v => { G105_MIN = v; }],
  GUNSHIP_SPEED: [() => GUNSHIP_SPEED, v => { GUNSHIP_SPEED = v; }],
  GUNSHIP_REFUEL_S: [() => GUNSHIP_REFUEL_S, v => { GUNSHIP_REFUEL_S = v; }],
  AIRSTRIKE_LEN: [() => AIRSTRIKE_LEN, v => { AIRSTRIKE_LEN = v; }],
  AIRSTRIKE_RADIUS: [() => AIRSTRIKE_RADIUS, v => { AIRSTRIKE_RADIUS = v; }],
  FIRE_RADIUS: [() => FIRE_RADIUS, v => { FIRE_RADIUS = v; }],
  FIRE_RADIUS_PARK: [() => FIRE_RADIUS_PARK, v => { FIRE_RADIUS_PARK = v; }],
  FIRE_S: [() => FIRE_S, v => { FIRE_S = v; }],
  FIRE_DPS: [() => FIRE_DPS, v => { FIRE_DPS = v; }],
  FIRE_Q: [() => FIRE_Q, v => { FIRE_Q = v; }],
  FIRE_TICK_S: [() => FIRE_TICK_S, v => { FIRE_TICK_S = v; }],
  AFTERBURN_S: [() => AFTERBURN_S, v => { AFTERBURN_S = v; }],
  AFTERBURN_DPS: [() => AFTERBURN_DPS, v => { AFTERBURN_DPS = v; }],
  FIRE_FEAR: [() => FIRE_FEAR, v => { FIRE_FEAR = v; }],
  HEAT_DPS_2: [() => HEAT_DPS_2, v => { HEAT_DPS_2 = v; }],
  HEAT_DPS_3: [() => HEAT_DPS_3, v => { HEAT_DPS_3 = v; }],
  CIV_HEAT_HP: [() => CIV_HEAT_HP, v => { CIV_HEAT_HP = v; }],
  HEAT_CLOSE: [() => HEAT_CLOSE, v => { HEAT_CLOSE = v; }],
  FOOT_HEAT_CLOSE: [() => FOOT_HEAT_CLOSE, v => { FOOT_HEAT_CLOSE = v; }],
  SOLDIER_REGEN_HPS: [() => SOLDIER_REGEN_HPS, v => { SOLDIER_REGEN_HPS = v; }],
  SOLDIER_REGEN_CAP: [() => SOLDIER_REGEN_CAP, v => { SOLDIER_REGEN_CAP = v; }],
  SOLDIER_REGEN_QUIET_S: [() => SOLDIER_REGEN_QUIET_S, v => { SOLDIER_REGEN_QUIET_S = v; }],
  FIRE_ROUTES_PER_STEP: [() => FIRE_ROUTES_PER_STEP, v => { FIRE_ROUTES_PER_STEP = v; }],
  FIRE_SPREAD_S: [() => FIRE_SPREAD_S, v => { FIRE_SPREAD_S = v; }],
  FIRE_SPREAD_TRIES: [() => FIRE_SPREAD_TRIES, v => { FIRE_SPREAD_TRIES = v; }],
  FIRE_CELLS_CAP: [() => FIRE_CELLS_CAP, v => { FIRE_CELLS_CAP = v; }],
  FIRE_REACH_PARK: [() => FIRE_REACH_PARK, v => { FIRE_REACH_PARK = v; }],
  FIRE_REACH_BLD: [() => FIRE_REACH_BLD, v => { FIRE_REACH_BLD = v; }],
  FIRE_WIND_REACH_LIGHT: [() => FIRE_WIND_REACH_LIGHT, v => { FIRE_WIND_REACH_LIGHT = v; }],
  FIRE_WIND_REACH_STRONG: [() => FIRE_WIND_REACH_STRONG, v => { FIRE_WIND_REACH_STRONG = v; }],
  FIRE_IGNITE_PARK: [() => FIRE_IGNITE_PARK, v => { FIRE_IGNITE_PARK = v; }],
  FIRE_IGNITE_BLD: [() => FIRE_IGNITE_BLD, v => { FIRE_IGNITE_BLD = v; }],
  FIRE_UPWIND_MUL: [() => FIRE_UPWIND_MUL, v => { FIRE_UPWIND_MUL = v; }],
  FIRE_PARK_S: [() => FIRE_PARK_S, v => { FIRE_PARK_S = v; }],
  FIRE_BLD_S: [() => FIRE_BLD_S, v => { FIRE_BLD_S = v; }],
  FIRE_BLD_PER_FLOOR_S: [() => FIRE_BLD_PER_FLOOR_S, v => { FIRE_BLD_PER_FLOOR_S = v; }],
  WIND_SHIFT_S: [() => WIND_SHIFT_S, v => { WIND_SHIFT_S = v; }],
  WIND_TURN_MAX: [() => WIND_TURN_MAX, v => { WIND_TURN_MAX = v; }],
  WIND_STR_CHANGE_P: [() => WIND_STR_CHANGE_P, v => { WIND_STR_CHANGE_P = v; }],
  FIRE_GUT_DMG: [() => FIRE_GUT_DMG, v => { FIRE_GUT_DMG = v; }],
  WET_SPRAY_S: [() => WET_SPRAY_S, v => { WET_SPRAY_S = v; }], WET_DROP_S: [() => WET_DROP_S, v => { WET_DROP_S = v; }],
  FIRE_SCORCH_DMG: [() => FIRE_SCORCH_DMG, v => { FIRE_SCORCH_DMG = v; }],
  ENGINE_RANGE_M: [() => ENGINE_RANGE_M, v => { ENGINE_RANGE_M = v; }], ENGINE_CELLS_S: [() => ENGINE_CELLS_S, v => { ENGINE_CELLS_S = v; }],
  ENGINE_KNOCK_S: [() => ENGINE_KNOCK_S, v => { ENGINE_KNOCK_S = v; }],
  MAFFS_LEN_MAX: [() => MAFFS_LEN_MAX, v => { MAFFS_LEN_MAX = v; }], MAFFS_W: [() => MAFFS_W, v => { MAFFS_W = v; }],
  MAFFS_BLD_KNOCK_S: [() => MAFFS_BLD_KNOCK_S, v => { MAFFS_BLD_KNOCK_S = v; }], WATER_KNOCK_DOWN_S: [() => WATER_KNOCK_DOWN_S, v => { WATER_KNOCK_DOWN_S = v; }],
  WATER_DEATH_P: [() => WATER_DEATH_P, v => { WATER_DEATH_P = v; }],
  BUCKET_R: [() => BUCKET_R, v => { BUCKET_R = v; }], BUCKET_PICK_R: [() => BUCKET_PICK_R, v => { BUCKET_PICK_R = v; }],
  BUCKET_STATION_S: [() => BUCKET_STATION_S, v => { BUCKET_STATION_S = v; }], BUCKET_SPEED: [() => BUCKET_SPEED, v => { BUCKET_SPEED = v; }],
  BUCKET_FILL_S: [() => BUCKET_FILL_S, v => { BUCKET_FILL_S = v; }], FIRE_ENGINE_LEASH_M: [() => FIRE_ENGINE_LEASH_M, v => { FIRE_ENGINE_LEASH_M = v; }],
  FIRE_CIV_REBUILD_S: [() => FIRE_CIV_REBUILD_S, v => { FIRE_CIV_REBUILD_S = v; }],
  FIRE_SOLDIER_DPS: [() => FIRE_SOLDIER_DPS, v => { FIRE_SOLDIER_DPS = v; }],
  FIRE_VEH_DELAY_S: [() => FIRE_VEH_DELAY_S, v => { FIRE_VEH_DELAY_S = v; }],
  FIRE_VEH_HP_PER_S: [() => FIRE_VEH_HP_PER_S, v => { FIRE_VEH_HP_PER_S = v; }],
  NUKE_IGNITE_IN: [() => NUKE_IGNITE_IN, v => { NUKE_IGNITE_IN = v; }],
  NUKE_IGNITE_R_MUL: [() => NUKE_IGNITE_R_MUL, v => { NUKE_IGNITE_R_MUL = v; }],
  NUKE_IGNITE_RING: [() => NUKE_IGNITE_RING, v => { NUKE_IGNITE_RING = v; }],
  BLAST_IGNITE_N: [() => BLAST_IGNITE_N, v => { BLAST_IGNITE_N = v; }],
  BOMB_IGNITE_P: [() => BOMB_IGNITE_P, v => { BOMB_IGNITE_P = v; }],
  SPARK_SHELL_P: [() => SPARK_SHELL_P, v => { SPARK_SHELL_P = v; }],
  SPARK_CLUSTER_P: [() => SPARK_CLUSTER_P, v => { SPARK_CLUSTER_P = v; }],
  SPARK_A10_P: [() => SPARK_A10_P, v => { SPARK_A10_P = v; }],
  NAPALM_LEN_MAX: [() => NAPALM_LEN_MAX, v => { NAPALM_LEN_MAX = v; }],
  NAPALM_W: [() => NAPALM_W, v => { NAPALM_W = v; }],
  NAPALM_S: [() => NAPALM_S, v => { NAPALM_S = v; }],
  FIRE_CHARGE_R: [() => FIRE_CHARGE_R, v => { FIRE_CHARGE_R = v; }],
  FIRE_CHARGE_S: [() => FIRE_CHARGE_S, v => { FIRE_CHARGE_S = v; }],
  FIRE_CHARGE_COST: [() => FIRE_CHARGE_COST, v => { FIRE_CHARGE_COST = v; }],
  SUPPLY_DROP_RADIUS: [() => SUPPLY_DROP_RADIUS, v => { SUPPLY_DROP_RADIUS = v; }],
  SUPPLY_DROP_WALL_HP: [() => SUPPLY_DROP_WALL_HP, v => { SUPPLY_DROP_WALL_HP = v; }],
  SUPPLY_CRATE_S: [() => SUPPLY_CRATE_S, v => { SUPPLY_CRATE_S = v; }],
  SUPPLY_CRATE_RADIUS: [() => SUPPLY_CRATE_RADIUS, v => { SUPPLY_CRATE_RADIUS = v; }],
  C4_COST: [() => C4_COST, v => { C4_COST = v; }],
  APC_RELOAD_S: [() => APC_RELOAD_S, v => { APC_RELOAD_S = v; }],
  AMMO_RTB: [() => AMMO_RTB, v => { AMMO_RTB = v; }],
  DEPOTS: [() => DEPOTS, v => { DEPOTS = v; }],
  DEPOT_RADIUS: [() => DEPOT_RADIUS, v => { DEPOT_RADIUS = v; }],
  NOFIRE_M: [() => NOFIRE_M, v => { NOFIRE_M = v; }],
  NOFIRE_BIG_M: [() => NOFIRE_BIG_M, v => { NOFIRE_BIG_M = v; }],
  NOFIRE_SCAN_M: [() => NOFIRE_SCAN_M, v => { NOFIRE_SCAN_M = v; }],
  GUARD_SPACING: [() => GUARD_SPACING, v => { GUARD_SPACING = v; }],
  GUARD_GATE_SPACING: [() => GUARD_GATE_SPACING, v => { GUARD_GATE_SPACING = v; }],
  GUARD_RANGE: [() => GUARD_RANGE, v => { GUARD_RANGE = v; }],
  GUARD_RATE: [() => GUARD_RATE, v => { GUARD_RATE = v; }],
  GUARD_DAMAGE: [() => GUARD_DAMAGE, v => { GUARD_DAMAGE = v; }],
  GUARD_ACC: [() => GUARD_ACC, v => { GUARD_ACC = v; }],
  GUARD_EYE_M: [() => GUARD_EYE_M, v => { GUARD_EYE_M = v; }],
  ZONE_GUARD_COST_MUL: [() => ZONE_GUARD_COST_MUL, v => { ZONE_GUARD_COST_MUL = v; }],
  DEMO_COST: [() => DEMO_COST, v => { DEMO_COST = v; }],
  DEMO_MAX_CELLS: [() => DEMO_MAX_CELLS, v => { DEMO_MAX_CELLS = v; }],
  DEMO_SPILL: [() => DEMO_SPILL, v => { DEMO_SPILL = v; }],
  CARRIER_PCT: [() => CARRIER_PCT, v => { CARRIER_PCT = v; }],
  CARRIER_WINDOW_S: [() => CARRIER_WINDOW_S, v => { CARRIER_WINDOW_S = v; }],
  STRUCT_DMG_MORTAR: [() => STRUCT_DMG_MORTAR, v => { STRUCT_DMG_MORTAR = v; }],
  STRUCT_DMG_BATTLESHIP: [() => STRUCT_DMG_BATTLESHIP, v => { STRUCT_DMG_BATTLESHIP = v; }],
  STRUCT_DMG_HOWITZER: [() => STRUCT_DMG_HOWITZER, v => { STRUCT_DMG_HOWITZER = v; }],
  STRUCT_DMG_AIRSTRIKE: [() => STRUCT_DMG_AIRSTRIKE, v => { STRUCT_DMG_AIRSTRIKE = v; }],
  STRUCT_DMG_DEPOT: [() => STRUCT_DMG_DEPOT, v => { STRUCT_DMG_DEPOT = v; }],
  STRUCT_DMG_FIREBOMB: [() => STRUCT_DMG_FIREBOMB, v => { STRUCT_DMG_FIREBOMB = v; }],
  SCAR_PX: [() => SCAR_PX, v => { SCAR_PX = v; }],
  SMOKE_MAX: [() => SMOKE_MAX, v => { SMOKE_MAX = v; }],
  SMOKE_S: [() => SMOKE_S, v => { SMOKE_S = v; }],
  SMOKE_WIND: [() => SMOKE_WIND, v => { SMOKE_WIND = v; }],
  CRATER_SLOW_MUL: [() => CRATER_SLOW_MUL, v => { CRATER_SLOW_MUL = v; }],
  RUBBLE_SLOW_MUL: [() => RUBBLE_SLOW_MUL, v => { RUBBLE_SLOW_MUL = v; }],
  BUILDING_CELL_FLOOR_VALUE: [() => BUILDING_CELL_FLOOR_VALUE, v => { BUILDING_CELL_FLOOR_VALUE = v; }],
  BILLION: [() => BILLION, v => { BILLION = v; }],
};
// ---- end TUNABLE ----

/** 0.24: full armor of a unit (mobile units: mobile.hp; street emplacements: hp), or undefined when it can't be hurt. */
export const maxHp = (spec: UnitSpec) => spec.mobile ? (spec.mobile.hp === Infinity ? undefined : spec.mobile.hp) : spec.hp;
