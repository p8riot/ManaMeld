/* Source map: original lessons, searchable reference entries and practice scenarios.
   Stable IDs and content versions identify progress. Bump the version if an answer changes.
   Educational summaries are not executable rules or official rulings. */
(function () {
    'use strict';
    const rules = 'https://magic.wizards.com/en/rules';
    const formats = 'https://magic.wizards.com/en/formats';
    const keywords = 'https://magic.wizards.com/en/keyword-glossary';
    const lessons = [
        ['start','Beginner','Your first match','Agree on a format, prepare a legal deck, decide who starts, shuffle and draw opening hands. Use the agreed mulligan procedure. The format determines starting life and other setup rules.','What should you agree on before drawing opening hands?',['The format and setup rules','The winner','The exact order of every card'],0,'Setup depends on the format, not a universal life total.',formats],
        ['mana','Beginner','Lands and mana','Lands are permanents that often produce mana. Normally you may play one land during your own main phase with priority and an empty stack. Playing a land is not casting a spell.','Can an ordinary land play be responded to as a spell?',['Yes','No','Only if it produces green mana'],1,'A land play is a special action, not a spell on the stack.',rules],
        ['types','Beginner','Card types and zones','A card in your hand is not yet on the battlefield. Spells normally go on the stack; a resolving permanent spell usually enters the battlefield. Instants and sorceries normally go to the graveyard after resolution.','Where does a normally resolving creature spell go?',['Library','Exile','Battlefield'],2,'A creature spell becomes a permanent on resolution.',rules],
        ['turn','Beginner','Your turn','The normal turn moves from beginning to first main, combat, second main and ending. The beginning phase contains untap, upkeep and draw. The ending phase contains end and cleanup steps. Card abilities can modify the sequence.','Which step normally comes immediately after upkeep?',['Draw','Declare blockers','Cleanup'],0,'The draw step follows upkeep in the beginning phase.',rules],
        ['cast','Beginner','Casting and priority','Check timing, choose required modes and targets, determine and pay the cost. A spell does not normally resolve just because it was cast. Players must get their chance to respond.','Does casting a spell immediately guarantee its result?',['Yes','No','Only for a creature'],1,'A spell may be responded to or countered before resolution.',rules],
        ['combat','Beginner','Combat fundamentals','The active player declares attackers, then the defending player declares eligible blockers. Combat damage follows. A blocked creature normally does not deal combat damage to the defending player unless an applicable ability changes that.','Who normally chooses blockers?',['The attacker','The defending player','The next player in turn order'],1,'The defending player chooses legal blockers for attacks against them or their defended objects.',rules],
        ['damage','Beginner','Damage and life','Damage to a player normally causes life loss, but effects can change that result. Paying life and losing life directly are not damage. Damage marked on creatures normally clears in cleanup.','Does paying 2 life count as taking damage?',['Yes','No','Only during combat'],1,'A life payment is not a damage event.',rules],
        ['deck','Intermediate','Building a balanced deck','Mana sources, playable costs, card advantage and interaction help a deck function. The right balance depends on format and strategy. Test opening hands and revise using observations rather than assuming a universal land count.','Which is a useful way to test a mana base?',['Ignore opening hands','Assume every deck needs the same lands','Sample opening hands and review early plays'],2,'Practice reveals whether a specific deck can cast its spells reliably.',formats],
        ['commander','Intermediate','Commander essentials','The normal Commander deck has 100 cards including its commander or commanders, follows color identity and singleton restrictions with exceptions, and normally starts at 40 life. Keep damage from each commander separate.','Does damage from two different commanders combine toward a single 21-damage loss condition?',['Yes','No','Only if both are the same color'],1,'The threshold is combat damage from the same commander to that player over the game.','https://magic.wizards.com/en/formats/commander'],
        ['stack','Intermediate','The stack','Spells and most activated or triggered abilities wait on the stack. When all players pass in succession, the top object resolves if the stack is nonempty; players get priority again as appropriate.','Two ordinary spells are on the stack. Which resolves first if everyone passes?',['The most recently added spell','The oldest spell','Both at once'],0,'The top object resolves first, not the entire stack at once.',rules],
        ['target','Intermediate','Targets and protections','An effect can affect a player without targeting them. Hexproof normally restricts targets chosen by opponents; shroud restricts targeting by everyone. Ward triggers when an opponent targets the permanent, rather than making the initial target illegal.','Does hexproof alone prevent damage to each player from a nontargeted spell?',['Yes','No','Only if the source is an instant'],1,'A nontargeted effect can still affect a player with hexproof.',keywords],
        ['triggers','Intermediate','Triggered abilities','A triggered ability watches for an event, such as the beginning of upkeep. Most triggers go on the stack the next time a player would receive priority. Triggering and resolving are separate events.','When should you change a life total for an ordinary upkeep life-gain trigger?',['As soon as the source is drawn','When the ability resolves','At every phase transition'],1,'Let responses and any relevant conditions be handled before recording resolution.',rules],
        ['cleanup','Advanced','Ending and cleanup','The end step and cleanup are distinct. During cleanup, excess cards are discarded as required, marked damage is removed and until-end-of-turn effects end. Priority is normally absent, with exceptions that can lead to another cleanup step.','When does marked creature damage normally clear?',['Beginning of end step','Cleanup','Declare blockers'],1,'Do not clear marked damage just because the end step begins.',rules],
        ['strike','Advanced','First and double strike','When a first combat damage step is needed, first strike and double strike determine who deals damage in that step. Double strike normally allows damage in the second step too if the creature remains eligible. Changes to abilities can affect eligibility.','Can an eligible creature with double strike deal damage in both combat damage steps?',['Yes','No','Only if unblocked'],0,'Double strike can apply in both steps; evaluate the creature at the relevant step.',keywords],
        ['replacement','Advanced','Replacement and prevention','Some effects replace or prevent an event rather than waiting to trigger after it. Where several apply, the rules may let the affected player or object controller choose among applicable effects. Some restrictions and special ordering rules take precedence.','Should you always double damage before applying prevention?',['Yes','No','Only if damage is combat damage'],1,'The applicable effects and required choices determine the outcome.',rules],
        ['departure','Advanced','Leaving a multiplayer game','When a player leaves, the game rules determine what happens to their owned objects, control effects and remaining objects. Do not just delete their panel and assume all related effects disappear. A match tracker may need manual updates.','Should a departed player remain eligible for future target selections?',['Yes','No','Only if they have a saved profile'],1,'Departed players are no longer participating; review related objects separately.',rules]
,
        ["opening-hand","Beginner","Keeping an opening hand","Check whether your hand can produce the needed colors and make early plays. Under the usual London procedure you redraw a full starting hand, then choose cards to put on the bottom when keeping. Multiplayer free mulligans and other exceptions change the number bottomed.","After one paid mulligan with a normal seven-card starting hand, how many cards do you keep?",["Seven","Six","Five"],1,"Draw seven and choose one to bottom under the stated assumptions.","https://magic.wizards.com/en/news/announcements/london-mulligan-2019-06-03"],
        ["ownership","Beginner","Owner and controller","The owner and current controller of a card can differ. Temporarily gaining control does not transfer ownership. A permanent normally goes to its owner’s graveyard if it dies.","You borrow control of an opponent’s creature and it dies. Whose graveyard receives it normally?",["Your graveyard","The owner’s graveyard","Neither, it is exiled"],1,"Control changes do not change ownership.","https://magic.wizards.com/en/rules"],
        ["creature-readiness","Beginner","Creature readiness","A creature normally needs to have been under your control continuously since your most recent turn began to attack or activate its own tap-symbol or untap-symbol abilities. Blocking does not have that restriction. Haste changes the restriction.","Can your untapped creature that entered this turn block on an opponent’s turn, assuming it is otherwise eligible?",["Yes","No","Only with haste"],0,"Blocking does not require continuous control since the start of your turn.","https://magic.wizards.com/en/keyword-glossary"],
        ["fixed-mana","Beginner","Fixed and generic mana","A generic cost may be paid with mana of any type, while a specific colored or colorless requirement needs the appropriate mana. Mana value is not necessarily the amount paid after modifiers.","Can one white mana pay a specifically colorless mana requirement?",["Yes","No","Only in Commander"],1,"A fixed colorless requirement is distinct from a generic cost.","https://magic.wizards.com/en/rules"],
        ["tokens-counters","Intermediate","Tokens and counters","A token can be a permanent, and counters can modify a permanent or represent a player resource. Marked damage is not a counter. A token can move to another zone but normally ceases to exist there as a state-based action.","Does two damage marked on a creature mean it has two minus-one/minus-one counters?",["Yes","No","Only on a token"],1,"Ordinary marked damage and counters are different game information.","https://magic.wizards.com/en/rules"],
        ["combat-distribution","Intermediate","Choosing combat damage assignments","Since the Foundations rules change in November 2024, the old mandatory blocker order is gone. For a creature facing several blockers, its controller chooses the distribution at combat damage. Trample still requires lethal assignment to all blockers before excess reaches the defended target.","Must you announce a fixed blocker order when blockers are declared under this rule?",["Yes","No","Only for a 5-power attacker"],1,"Choose the distribution during the damage step; the former mandatory order is not used.","https://magic.wizards.com/en/news/announcements/foundations-update-bulletin"],
        ["storm-count","Intermediate","Counting storm copies","Storm counts spells cast before the storm spell this turn, including opponents’ spells. Copies placed directly on the stack are not themselves cast. Track the original and copies separately.","Three spells were cast before a spell with one storm ability. How many copies does that ability create?",["Three","Four","Zero"],0,"There are three copies in addition to the original spell.","https://magic.wizards.com/en/news/feature/modern-horizons-3-mechanics"],
        ["monarch-guide","Intermediate","Tracking the monarch","The game begins without a monarch. Once someone becomes monarch, the designation can move between players. It has an end-step draw trigger and a combat damage transfer trigger. Record the change after the applicable ability resolves.","When the monarch’s normal draw trigger occurs, does the card draw happen merely because the tracker shows the monarch?",["Yes","No","Only in a team match"],1,"The tracker records the designation; the trigger still follows the actual game rules.","https://magic.wizards.com/en/news/feature/commander-legends-release-notes-2020-11-06"],
        ["state-checks","Advanced","State-based actions and destruction","State-based actions check the game at appropriate times before priority. A creature with zero or less toughness normally goes to its owner’s graveyard, not through destruction. Indestructible does not stop that action.","A creature with indestructible has zero toughness. With no other effects, does indestructible keep it on the battlefield?",["Yes","No","Only if it has a counter"],1,"Zero toughness is a different state-based action from destruction.","https://magic.wizards.com/en/rules"],
        ["proliferate-guide","Advanced","Choosing proliferate recipients","Choose any number of players and permanents already carrying counters, then add one of each kind already present on each chosen recipient. You may leave recipients out, and do not add a new counter kind this way.","You choose a permanent with two charge counters and one shield counter. How many kinds of counter receive an additional counter?",["Zero","One","Two"],2,"Both existing kinds receive one additional counter under normal conditions.","https://magic.wizards.com/en/news/feature/modern-horizons-3-mechanics"],
        ["damage-modes","Advanced","Damage versus its consequences","A damage event can produce life loss, poison, marked damage or other effects, depending on the source and target. Lifelink uses damage actually dealt, not the damage originally proposed. Prevention may reduce the amount dealt.","A lifelink source would deal 5 damage, but 2 is prevented. How much life is gained absent other effects?",["Five","Three","Two"],1,"Only the three damage actually dealt contributes to the lifelink gain.","https://magic.wizards.com/en/rules"],
        ["ring-progress","Advanced","Ring progress and bearer","The Ring emblem belongs to the player and gains abilities as that player is tempted, up to four abilities. The player chooses a creature as Ring-bearer if possible. Changing or losing the bearer does not reset the emblem’s unlocked abilities.","Your Ring-bearer leaves after you have unlocked three abilities. Does that alone reset your Ring progress?",["Yes","No","Only if it died in combat"],1,"Progress belongs to the emblem, not the creature.","https://magic.wizards.com/en/news/feature/the-lord-of-the-rings-tales-of-middle-earth-mechanics"]
    ].map(([id,level,title,body,question,choices,answer,explanation,source])=>({id,version:1,level,title,body,question,choices,answer,explanation,source}));

    lessons.push(...[
  {
    "id": "format-check",
    "version": 1,
    "level": "Intermediate",
    "title": "Checking format eligibility",
    "body": "Before using a deck at an event, compare the chosen format’s card pool, deck construction and current bans. A local deck structure review cannot establish card eligibility.",
    "question": "A deck has the minimum number of cards. Does that prove it is legal?",
    "choices": [
      "Yes",
      "No",
      "Only in Modern"
    ],
    "answer": 1,
    "explanation": "Check the current format and restrictions independently.",
    "source": "https://magic.wizards.com/en/banned-restricted-list",
    "reviewed": "2026-12-03"
  },
  {
    "id": "apnap-order",
    "version": 1,
    "level": "Advanced",
    "title": "Simultaneous triggered abilities",
    "body": "When several players must put triggers onto the stack together, the active player places theirs first and each other player follows in turn order. Each player chooses the order of their own simultaneous triggers where permitted.",
    "question": "In a two-player game, both players have ordinary simultaneous triggers. Whose triggers are normally on top?",
    "choices": [
      "Active player",
      "Nonactive player",
      "Neither uses the stack"
    ],
    "answer": 1,
    "explanation": "The nonactive player places their triggers after the active player.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-03"
  },
  {
    "id": "planning-tempo",
    "version": 1,
    "level": "Intermediate",
    "title": "Tempo and resources",
    "body": "Efficient removal may buy time even if it trades one card for one card. Drawing cards builds resources but can leave a threat unanswered. Evaluate both the immediate board and future turns.",
    "question": "What is the better choice in every game?",
    "choices": [
      "Always draw cards",
      "Always remove a creature",
      "It depends on the board and your plan"
    ],
    "answer": 2,
    "explanation": "Neither approach is universal; consider timing and threats.",
    "source": "https://magic.wizards.com/en/news/feature/control-decks-2014-10-06",
    "reviewed": "2026-12-03"
  },
  {
    "id": "flashback-practice",
    "version": 1,
    "level": "Advanced",
    "title": "Casting from the graveyard",
    "body": "Flashback grants a way to cast eligible spells from your graveyard. Paying the alternate cost does not waive timing or required additional costs. The spell is exiled when it leaves the stack if its flashback cost was paid.",
    "question": "An eligible spell cast with flashback is countered. Where does it go?",
    "choices": [
      "Hand",
      "Exile",
      "Graveyard"
    ],
    "answer": 1,
    "explanation": "The flashback replacement applies when the spell leaves the stack.",
    "source": "https://magic.wizards.com/en/news/feature/foundations-release-notes",
    "reviewed": "2026-12-03"
  }
]);

    const entries = [
        ['Priority','Rules','Permission to take eligible actions. Passing priority is not the same as ending a turn.'],
        ['Stack','Rules','Ordered zone for spells and most abilities awaiting resolution. The top object is handled first.'],
        ['State-based actions','Rules','Automatic game checks performed at prescribed times, including many loss and creature-death conditions.'],
        ['Triggered ability','Rules','An ability that reacts to a specified game event. Most use the stack.'],
        ['Activated ability','Rules','An ability with a cost and an effect, commonly separated by a colon. Timing restrictions may apply.'],
        ['Static ability','Rules','An ability that continuously applies while its applicable conditions hold.'],
        ['Replacement effect','Rules','Changes an event as it would happen, rather than triggering afterward.'],
        ['Prevention effect','Rules','Stops some or all applicable damage before it occurs.'],
        ['Hexproof','Keywords','Normally prevents opposing spells and abilities from targeting the protected player or permanent.'],
        ['Shroud','Keywords','Prevents any player from targeting the protected object or player with spells or abilities.'],
        ['Ward','Keywords','A triggered ability that can counter an opposing spell or ability that targets the permanent unless its cost is paid.'],
        ['Indestructible','Keywords','Prevents destruction, but not every way of leaving the battlefield.'],
        ['Lifelink','Keywords','Damage dealt by a source with lifelink also causes its controller to gain that much life, subject to applicable effects.'],
        ['Deathtouch','Keywords','Nonzero damage from this source can be lethal to a creature under state-based actions.'],
        ['Trample','Keywords','Can permit excess combat damage to reach the attacked player or object after required assignments.'],
        ['Flying','Keywords','A flying creature normally can be blocked only by creatures with flying or reach.'],
        ['Reach','Keywords','Allows a creature to block a creature with flying, subject to other restrictions.'],
        ['Vigilance','Keywords','Attacking does not cause this creature to tap.'],
        ['Haste','Keywords','Allows a creature to attack and use its own tap or untap symbol abilities without the normal control-duration restriction.'],
        ['First strike','Keywords','Changes combat damage step eligibility so a creature can deal damage in the earlier step.'],
        ['Double strike','Keywords','Can allow a creature to deal damage in both combat damage steps.'],
        ['Infect','Keywords','Damage to players produces poison counters and damage to creatures produces minus-one/minus-one counters instead of their ordinary results.'],
        ['Toxic','Keywords','Combat damage to a player also gives that player the specified number of poison counters.'],
        ['Protection','Keywords','Restricts applicable damage, attachments, blockers and targeting involving the stated quality.'],
        ['Mana value','Rules','Numeric value derived from the mana cost, not necessarily the mana actually paid. X and split cards have context-specific rules.'],
        ['Color identity','Formats','Commander deckbuilding classification that includes colors in mana costs and rules text plus relevant color indicators and characteristics, with exceptions.'],
        ['Commander','Formats','Multiplayer-focused singleton deckbuilding format with commander-specific rules; consult the official format page.'],
        ['Standard','Formats','Rotating constructed format; consult the official list for currently permitted sets and cards.'],
        ['Draft','Formats','Limited format where players select cards from packs to build their decks.'],
        ['Sealed','Formats','Limited format where players build from a provided pool of cards.'],
        ['Two-Headed Giant','Formats','Team variant involving shared life and team turns; official rules differ from ordinary custom team games.'],
        ['Aggro','Strategy','An approach that seeks to pressure opponents and win quickly.'],
        ['Control','Strategy','An approach that seeks to manage threats and win through sustained advantage.'],
        ['Midrange','Strategy','An approach balancing efficient threats and interaction across different stages of a game.'],
        ['Combo','Strategy','An approach using cards whose combined interactions create powerful outcomes.'],
        ['Ramp','Strategy','Increasing available mana beyond ordinary land development to enable earlier or larger plays.'],
        ['Card advantage','Strategy','Gaining access to more useful resources relative to opponents.'],
        ['Tempo','Strategy','Gaining a lead in development or available actions, often through efficient interaction.'],
        ['Mana curve','Strategy','Distribution of card mana values; useful for evaluating what a deck can play at different stages.'],
        ['Removal','Strategy','Cards or abilities that neutralize opposing threats, with different restrictions and permanence.'],
        ['Mulligan','Rules','Procedure for replacing an opening hand, with details depending on format and applicable rules.'],
        ['Token','Rules','A game object representing a permanent that is not represented by a regular card.'],
        ['Counter','Rules','A marker on a player or object with a specified rules meaning; not the same as countering a spell.'],
        ['Lore and settings','Lore','Explore official stories and settings through the linked Magic Story directory. Local summaries do not reproduce published fiction.']
,
        ["Owner","Rules","The person who began the game with the card in their deck, or otherwise owns it under the rules. Control can change independently.","https://magic.wizards.com/en/rules"],
        ["Controller","Rules","The player currently controlling an object. A control change does not by itself change ownership.","https://magic.wizards.com/en/rules"],
        ["Generic mana","Rules","A cost payable with any type of mana, subject to payment restrictions.","https://magic.wizards.com/en/rules"],
        ["Colorless mana","Rules","A mana type distinct from the five colors; some costs specifically require it.","https://magic.wizards.com/en/rules"],
        ["Mana ability","Rules","An ability meeting the rules definition for mana abilities, normally resolved without using the stack. Not every ability that produces mana qualifies.","https://magic.wizards.com/en/rules"],
        ["Summoning sickness","Rules","Informal term for the control-duration restriction on attacking and using a creature’s own tap or untap symbol abilities.","https://magic.wizards.com/en/keyword-glossary"],
        ["Menace","Keywords","Normally requires at least two creatures to block this attacker if it is blocked at all.","https://magic.wizards.com/en/keyword-glossary"],
        ["Defender","Keywords","Normally stops a creature from attacking, but does not stop it from blocking.","https://magic.wizards.com/en/keyword-glossary"],
        ["Scry","Keywords","Inspect the specified number of top cards, choose which go to the bottom and arrange the remaining ones on top.","https://magic.wizards.com/en/rules"],
        ["Surveil","Keywords","Inspect the specified top cards, choose which go to the graveyard and arrange the rest on top.","https://magic.wizards.com/en/rules"],
        ["Flash","Keywords","Permits casting a card at times you could cast an instant, subject to other restrictions.","https://magic.wizards.com/en/keyword-glossary"],
        ["Equip","Keywords","An activated ability used to attach Equipment to an eligible creature you control, normally with sorcery timing.","https://magic.wizards.com/en/rules"],
        ["Storm","Keywords","A cast trigger that creates copies according to the number of spells cast earlier in the turn.","https://magic.wizards.com/en/news/feature/modern-horizons-3-mechanics"],
        ["Proliferate","Keywords","Choose players or permanents with counters and increase each existing counter kind on every chosen recipient by one.","https://magic.wizards.com/en/news/feature/modern-horizons-3-mechanics"],
        ["Combat damage assignment","Rules","The old mandatory blocker order was removed in November 2024. Damage distribution occurs at the damage step, subject to trample and other applicable rules.","https://magic.wizards.com/en/news/announcements/foundations-update-bulletin"],
        ["London mulligan","Rules","Redraw a starting-size hand and, when keeping, bottom the required number of cards based on paid mulligans.","https://magic.wizards.com/en/news/announcements/london-mulligan-2019-06-03"],
        ["Monarch","Mechanics","A player designation with built-in draw and combat-damage transfer triggers. No one begins as monarch.","https://magic.wizards.com/en/news/feature/commander-legends-release-notes-2020-11-06"],
        ["Day and night","Mechanics","Game-wide states that can transition according to spell-casting activity and card effects. They are not separate per-player states.","https://magic.wizards.com/en/news/feature/innistrad-midnight-hunt-mechanics"],
        ["Ring-bearer","Mechanics","A creature designated for the player’s Ring abilities. The emblem retains unlocked abilities if the bearer changes.","https://magic.wizards.com/en/news/feature/the-lord-of-the-rings-tales-of-middle-earth-mechanics"],
        ["Commander tax","Formats","An additional generic cost of two for each previous cast of that commander from the command zone during the game.","https://magic.wizards.com/en/formats/commander"],
        ["Win condition","Strategy","A route to ending the game in your favor. Review whether a deck can reach its intended result against interaction.","https://magic.wizards.com/en/rules"],
        ["Redundancy","Strategy","Using multiple cards that serve related roles so a plan is less dependent on drawing one specific card.","https://magic.wizards.com/en/rules"],
        ["Mana fixing","Strategy","Improving access to required mana colors or types. A mana source can fix colors without increasing total available mana.","https://magic.wizards.com/en/rules"],
        ["Goldfishing","Strategy","Practicing a deck alone to review draws and sequencing, without claiming to simulate opponents or a real win rate.","https://magic.wizards.com/en/rules"]
    ].map(([title,category,body,source],i)=>({id:`reference-${i+1}`,title,category,body,source:source||(category==='Keywords'?keywords:category==='Formats'?formats:category==='Lore'?'https://magic.wizards.com/en/story':rules)}));

    entries.push(...[
  {
    "id": "format-pioneer",
    "title": "Pioneer",
    "category": "Formats",
    "body": "A nonrotating constructed format beginning with Return to Ravnica-era cards. Normally two players start at 20 life; decks contain at least 60 cards, with usual four-copy restrictions and a sideboard of up to 15. Check the current format and banned list before play.",
    "source": "https://magic.wizards.com/en/formats/pioneer",
    "aliases": [
      "nonrotating",
      "constructed"
    ],
    "related": [
      "reference-28"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "format-modern",
    "title": "Modern",
    "category": "Formats",
    "body": "A nonrotating constructed format with a larger card pool than Pioneer. Normally two players, 20 starting life, at least 60 cards and up to 15 sideboard cards. Expansion eligibility, bans and exceptions require the current format page.",
    "source": "https://magic.wizards.com/en/formats/modern",
    "aliases": [
      "constructed"
    ],
    "related": [
      "format-pioneer"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "format-pauper",
    "title": "Pauper",
    "category": "Formats",
    "body": "A constructed format focused on cards printed at common rarity in an eligible paper or digital release. Normally two players, 20 life, at least 60 cards and up to 15 sideboard cards. Rarity eligibility and bans must be checked rather than inferred from one printing.",
    "source": "https://magic.wizards.com/en/formats/pauper",
    "aliases": [
      "commons",
      "rarity"
    ],
    "related": [
      "format-modern"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "format-legality",
    "title": "Format legality",
    "category": "Formats",
    "body": "Check the chosen format and the current banned or restricted list separately. A correct deck size does not establish legality; printing, identity, card pool and exceptions may matter. ManaMeld does not verify live legality.",
    "source": "https://magic.wizards.com/en/banned-restricted-list",
    "aliases": [
      "banlist",
      "bans",
      "restricted"
    ],
    "related": [
      "format-pioneer",
      "format-modern",
      "format-pauper"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-dominaria",
    "title": "Dominaria",
    "category": "Lore",
    "body": "Setting overview, ancient era through the later return: Dominaria is a central world of Magic history. The conflict between Urza and Mishra scarred the plane; later stories revisit its history and threats. The publisher timeline is the authority for exact chronology.",
    "source": "https://magic.wizards.com/en/story/dominaria-plane",
    "aliases": [
      "plane",
      "brothers war"
    ],
    "related": [
      "lore-brothers-war",
      "lore-urza"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-brothers-war",
    "title": "The Brothers’ War",
    "category": "Lore",
    "body": "Ancient Dominaria, revisited in the 2022 set. The rival brothers Urza and Mishra pursued artifact-based power; their conflict escalated into a destructive war. The set uses a later story’s look into the past; distinguish the fictional era from the product release.",
    "source": "https://magic.wizards.com/en/products/the-brothers-war",
    "aliases": [
      "mishra",
      "urza",
      "2022"
    ],
    "related": [
      "lore-dominaria",
      "lore-urza",
      "set-brothers-war"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-urza",
    "title": "Urza",
    "category": "Lore",
    "body": "Brothers’ War and subsequent eras: Urza became a Planeswalker whose struggle against Phyrexia shaped much of Dominaria’s history. His opposition to Phyrexia did not make every action morally justified. See the official character overview.",
    "source": "https://magic.wizards.com/en/story/urza-planeswalker",
    "aliases": [
      "planeswalker",
      "brothers war"
    ],
    "related": [
      "lore-brothers-war",
      "lore-dominaria"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-mishra",
    "title": "Mishra",
    "category": "Lore",
    "body": "Brothers’ War era: Mishra was Urza’s brother and rival. Their struggle over artifact knowledge and power escalated into war; the 2022 set revisits Mishra’s role.",
    "source": "https://magic.wizards.com/en/news/making-magic/the-brothers-war-card-stories-part-1",
    "aliases": [
      "brothers war",
      "artifact"
    ],
    "related": [
      "lore-brothers-war",
      "lore-urza"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-phyrexia",
    "title": "Old Phyrexia and New Phyrexia",
    "category": "Lore",
    "body": "Historical overview, not current-world status: Old Phyrexia was an artificial plane associated with transformation into a machine-like form. Mirrodin later became New Phyrexia after a distinct invasion and transformation. These are different settings and eras.",
    "source": "https://magic.wizards.com/en/news/feature/planeswalkers-guide-to-phyrexia-all-will-be-one",
    "aliases": [
      "mirrodin",
      "phyrexian",
      "plane"
    ],
    "related": [
      "lore-dominaria",
      "lore-urza"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "set-brothers-war",
    "title": "The Brothers’ War (set)",
    "category": "Sets & history",
    "body": "2022 release revisiting an ancient conflict. Artifact-focused mechanics include prototype and powerstones. Consult the product page for release material and the separate mechanics article for exact game behavior.",
    "source": "https://magic.wizards.com/en/news/feature/the-brothers-war-mechanics",
    "aliases": [
      "bro",
      "2022",
      "artifact"
    ],
    "related": [
      "lore-brothers-war",
      "mechanic-prototype",
      "token-powerstone"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "set-foundations",
    "title": "Foundations (set)",
    "category": "Sets & history",
    "body": "2024 set designed as an introduction and foundation for play. Returning mechanics include flashback and prowess; the release coincided with the removal of required combat damage assignment order. Current rules supersede the old release notes.",
    "source": "https://magic.wizards.com/en/news/feature/foundations-release-notes",
    "aliases": [
      "fdn",
      "2024"
    ],
    "related": [
      "mechanic-flashback",
      "mechanic-prowess",
      "reference-59"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-flashback",
    "title": "Flashback",
    "category": "Mechanics",
    "body": "A specified alternative cost lets you cast an eligible card from your graveyard. A spell cast this way is exiled instead of moving anywhere else when it leaves the stack. Check timing and other costs.",
    "source": "https://magic.wizards.com/en/news/feature/foundations-release-notes",
    "aliases": [
      "graveyard",
      "alternative cost"
    ],
    "related": [
      "reference-2"
    ],
    "tools": [
      "mana-cost"
    ],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-prowess",
    "title": "Prowess",
    "category": "Mechanics",
    "body": "When you cast a noncreature spell, a creature with prowess gets a temporary +1/+1 when its triggered ability resolves. Copying a spell without casting does not itself trigger prowess.",
    "source": "https://magic.wizards.com/en/news/feature/foundations-mechanics",
    "aliases": [
      "noncreature",
      "cast trigger"
    ],
    "related": [
      "reference-4"
    ],
    "tools": [
      "stats"
    ],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-prototype",
    "title": "Prototype",
    "category": "Mechanics",
    "body": "An alternate way to cast certain artifact creature spells using their smaller cost and indicated characteristics. The prototype characteristics apply while the spell is on the stack and the resulting permanent remains on the battlefield; consult exact card text.",
    "source": "https://magic.wizards.com/en/news/feature/the-brothers-war-mechanics",
    "aliases": [
      "artifact",
      "alternate cost"
    ],
    "related": [
      "set-brothers-war"
    ],
    "tools": [
      "mana-cost"
    ],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "token-powerstone",
    "title": "Powerstone token",
    "category": "Tokens",
    "body": "An artifact token that can tap for colorless mana. That mana has a spending restriction: it cannot be spent to cast a nonartifact spell. Track the token and the restricted mana separately.",
    "source": "https://magic.wizards.com/en/news/feature/the-brothers-war-mechanics",
    "aliases": [
      "colorless",
      "artifact"
    ],
    "related": [
      "mechanic-prototype",
      "reference-48"
    ],
    "tools": [
      "mana-cost"
    ],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "token-treasure",
    "title": "Treasure token",
    "category": "Tokens",
    "body": "A predefined artifact token normally sacrificed with a tap activation to produce one mana of any color. Track created and spent instances separately; exact card effects can differ.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "artifact",
      "mana fixing"
    ],
    "related": [
      "reference-42",
      "reference-36"
    ],
    "tools": [
      "doublers",
      "mana-cost"
    ],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "token-clue",
    "title": "Clue token",
    "category": "Tokens",
    "body": "A predefined artifact token with a paid sacrifice ability to draw a card. It is not a card drawn until the ability resolves. Track the token on the battlefield.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "investigate",
      "card draw"
    ],
    "related": [
      "reference-42",
      "reference-37"
    ],
    "tools": [
      "doublers"
    ],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "counter-shield",
    "title": "Shield counter",
    "category": "Counters",
    "body": "A shield counter can replace destruction by an effect or prevent damage, removing a counter as appropriate. It does not protect a creature from all state-based actions or sacrifice. Consult the applicable effect and rules.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "shield",
      "prevention"
    ],
    "related": [
      "reference-8",
      "reference-43"
    ],
    "tools": [
      "damage"
    ],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "counter-loyalty",
    "title": "Loyalty counter",
    "category": "Counters",
    "body": "Planeswalker loyalty tracks its ability costs and damage results. A planeswalker with zero loyalty is put into its owner’s graveyard as a state-based action. Do not treat loyalty as player life.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "planeswalker",
      "loyalty"
    ],
    "related": [
      "reference-3",
      "reference-43"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "strategy-role",
    "title": "Role assignment",
    "category": "Strategy",
    "body": "Your role changes with the opponent and current board. An aggressive deck may need to defend against a faster opponent; a controlling deck may need to apply pressure before the opponent gains more resources. Treat role as a decision, not a rules classification.",
    "source": "https://magic.wizards.com/en/news/feature/role-assignment-2015-01-05",
    "aliases": [
      "tempo",
      "matchup"
    ],
    "related": [
      "reference-32",
      "reference-33",
      "reference-34"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "strategy-curve",
    "title": "Early-turn sequencing",
    "category": "Strategy",
    "body": "Plan a first few turns using your opening hand, available colors and timing. A tapped land can delay a play; a flexible mana source may enable more choices. Practice alternative sequences before changing a deck.",
    "source": "https://magic.wizards.com/en/news/feature/how-build-midrange-2017-02-07",
    "aliases": [
      "sequencing",
      "mana curve"
    ],
    "related": [
      "reference-39",
      "reference-67"
    ],
    "tools": [
      "mana-cost",
      "probability"
    ],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "strategy-tempo",
    "title": "Tempo versus card advantage",
    "category": "Strategy",
    "body": "An efficient answer can buy time without gaining cards; a slower draw spell can build resources while giving up immediate board development. Choose based on your plan, threats and remaining life.",
    "source": "https://magic.wizards.com/en/news/feature/control-decks-2014-10-06",
    "aliases": [
      "interaction",
      "card advantage"
    ],
    "related": [
      "reference-37",
      "reference-38"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "glossary-apnap",
    "title": "APNAP order",
    "category": "Rules",
    "body": "Active player, then nonactive players in turn order. When multiple players must put triggered abilities on the stack at the same time, each orders their own triggers in the appropriate sequence. Later players’ objects will normally be above earlier ones.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "active player nonactive player",
      "triggers"
    ],
    "related": [
      "reference-4",
      "reference-2"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "glossary-sba",
    "title": "SBA (state-based action)",
    "category": "Rules",
    "body": "A game check made automatically at the times specified by the rules, rather than an object added to the stack. Examples include a creature with lethal marked damage or a planeswalker with zero loyalty.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "sba",
      "state based"
    ],
    "related": [
      "reference-3",
      "counter-loyalty"
    ],
    "tools": [],
    "reviewed": "2026-12-03",
    "revision": "November 6, 2026 rules / dated publisher source; format information checked 2026-12-03",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  }
]);

    entries.push(...[
  {
    "id": "mechanic-planechase",
    "title": "Planechase",
    "category": "Mechanics",
    "body": "The planar die has one planeswalker face, one chaos face and four blank faces. A voluntary roll is a main-phase special action with priority and an empty stack; its ordinary cost counts prior voluntary rolls that turn. Resolve resulting triggers separately. See rules 107.11–12 and 901.9.",
    "source": "https://magic.wizards.com/en/formats/planechase",
    "aliases": [
      "planar die",
      "chaos",
      "planeswalk"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-schemes",
    "title": "Archenemy schemes",
    "category": "Mechanics",
    "body": "A scheme is a supplementary card, not a permanent. In the ordinary Archenemy variant, reveal the next scheme at the archenemy’s precombat main phase. Handle scheme triggers and ongoing schemes at the table; see rule 904.",
    "source": "https://magic.wizards.com/en/formats/archenemy",
    "aliases": [
      "scheme",
      "archenemy"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-attractions",
    "title": "Attractions and visits",
    "category": "Mechanics",
    "body": "An Attraction deck is separate from the ordinary deck. At the appropriate precombat main phase, a player controlling Attractions rolls a d6; compare the result with each controlled Attraction’s lit numbers to identify visit triggers. See rules 701.52 and 718.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "attraction",
      "visit",
      "die"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-tickets",
    "title": "Tickets and stickers",
    "category": "Mechanics",
    "body": "Tickets are player counters spent on applicable sticker costs. Confirm eligible revealed sticker sheets and ownership of the object receiving a sticker. The manual ticket tracker does not apply stickers or pay costs. Check format eligibility. See rules 107.17 and 123.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "ticket counter",
      "sticker",
      "unfinity"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-sagas",
    "title": "Sagas and lore counters",
    "category": "Mechanics",
    "body": "Ordinary Sagas enter with lore and gain a lore counter at their controller’s precombat main phase. Chapter abilities trigger when their thresholds are crossed; read-ahead and other exceptions apply. Review sacrifice after the final chapter leaves the stack. See rule 715.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "saga",
      "lore",
      "chapter"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-classes",
    "title": "Classes and levels",
    "category": "Mechanics",
    "body": "Class levels are designations, not counters. Class level abilities ordinarily use sorcery timing and the preceding level must be reached first. A level tracker is only a manual record; check costs and abilities. See rule 717.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "class level",
      "designation"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-rooms",
    "title": "Rooms and doors",
    "category": "Mechanics",
    "body": "A Room permanent can have independently locked or unlocked halves. Voluntary unlocking ordinarily requires main-phase priority, an empty stack and the appropriate mana cost. Use separate manual door trackers and handle unlock triggers at the table. See rule 709.5.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "room",
      "lock",
      "door",
      "unlock"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "mechanic-initiative",
    "title": "Initiative and Undercity",
    "category": "Mechanics",
    "body": "Only one player holds the initiative. Taking it or reaching its holder’s upkeep leads to a venture trigger; combat damage can transfer it. The app records the agreed holder and dungeon progress, not automatic room rewards. See rule 727.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "initiative",
      "undercity",
      "dungeon"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  }
]);

    const scenarios = [
        ['lab-priority','Responding to a spell','A player casts an ordinary spell. Another player adds an instant above it. Everyone passes.','Which object resolves next?',['The original spell','The instant','Both simultaneously'],1,'The instant is on top of the stack. After it resolves, priority returns.'],
        ['lab-target','Hexproof versus global damage','An opponent has hexproof. A spell deals damage to each player and does not target anyone.','Does hexproof alone stop the damage?',['Yes','No','It stops half'],1,'Hexproof is a targeting restriction, not general damage prevention.'],
        ['lab-ward','Ward is not shroud','Your spell legally targets an opposing creature with ward. Assume no other restrictions.','What happens?',['The target was illegal','Ward triggers','The creature immediately dies'],1,'Ward triggers and may counter the spell or ability unless paid.'],
        ['lab-block','Blocked attacker','A creature without trample is blocked. Its sole blocker leaves before combat damage. No other effects apply.','Does the attacker normally deal damage to the defending player?',['Yes','No','Only if it has haste'],1,'It remains blocked; removing its blocker does not make it unblocked.'],
        ['lab-cleanup','End step versus cleanup','A creature has marked damage and a temporary until-end-of-turn modifier. The end step begins.','What normally happens to the damage at this point?',['It clears immediately','It stays until cleanup','It becomes a counter'],1,'Cleanup handles normal damage removal and until-end-of-turn expiration.'],
        ['lab-life','Life restriction','A player has 20 life and an applicable effect says they cannot gain life. A 3-life gain ability resolves.','What is their resulting life, assuming no other changes?',['23','17','20'],2,'The gain is prohibited.'],
        ['lab-commander','Separate commander damage','In an ordinary Commander game, one player has taken 12 combat damage from one commander and 9 from another.','Is the 21-damage threshold met by combining them?',['Yes','No','Only if they are teammates'],1,'Commander combat damage is tracked separately for each commander.'],
        ['lab-payment','Life payment','A player pays life as a cost. A separate ability triggers only when that player is dealt damage.','Does paying life alone trigger it?',['Yes','No','Only on their turn'],1,'Life payment does not constitute damage.']
,
        ["lab-mulligan","Two paid mulligans","In a normal seven-card starting hand game, you take two paid London mulligans. There are no other changes.","How many cards must you bottom when you keep?",["Two","One","Five"],0,"You keep five after putting two of the seven drawn cards on the bottom.","https://magic.wizards.com/en/news/announcements/london-mulligan-2019-06-03"],
        ["lab-block-distribution","Dividing damage among blockers","An ordinary 5-power creature is blocked by a 2/3 and a 3/4. It has no trample and no other relevant abilities.","Can its controller assign all five damage to the 3/4?",["No, it must damage the 2/3 first","Yes","Only if the 2/3 is tapped"],1,"There is no mandatory blocker assignment order under the Foundations change.","https://magic.wizards.com/en/news/announcements/foundations-update-bulletin"],
        ["lab-trample","Trampling past two blockers","A 7-power trampler faces two blockers with toughness 2 and 3, no damage marked and no relevant abilities or other damage sources.","What is the most damage it can assign to the defending player?",["Seven","Five","Two"],2,"Reserve five damage for lethal assignments to the blockers, leaving two.","https://magic.wizards.com/en/rules"],
        ["lab-lifelink","Prevented lifelink damage","A lifelink source would deal six damage to a player. Four is prevented, and nothing else modifies the event.","How much life does the source’s controller gain?",["Six","Two","Four"],1,"Two damage actually occurs, so the gain is two.","https://magic.wizards.com/en/rules"],
        ["lab-zero-toughness","Indestructible and zero toughness","A 2/2 creature with indestructible receives two minus-one/minus-one counters. Nothing else affects it.","What happens when state-based actions are checked?",["It goes to its owner’s graveyard","It survives as a 0/0","Its counters disappear"],0,"The zero-toughness action does not destroy the creature.","https://magic.wizards.com/en/rules"],
        ["lab-storm","Storm across players","You cast two spells; an opponent casts one. You then cast a spell with storm. One spell copy placed directly on the stack earlier was not cast.","How many storm copies are created by one storm trigger?",["Four","Three","Two"],1,"Count the three earlier cast spells, not the uncast copy.","https://magic.wizards.com/en/news/feature/modern-horizons-3-mechanics"],
        ["lab-proliferate","Mixed counter kinds","You choose a creature with a charge counter and two plus-one/plus-one counters while proliferating. No replacement applies.","What are the new counter quantities?",["Two charge and three plus-one/plus-one","One charge and four plus-one/plus-one","Two charge and two plus-one/plus-one"],0,"Each counter kind on the chosen creature increases by one.","https://magic.wizards.com/en/news/feature/modern-horizons-3-mechanics"],
        ["lab-fixed-mana","Paying a colorless requirement","A spell costs two generic mana and one specifically colorless mana. You have three green mana and no other payment options.","Can you pay that cost?",["Yes","No","Only if it is an artifact"],1,"Green can pay generic but not the specifically colorless symbol.","https://magic.wizards.com/en/rules"],
        ["lab-tax","Commander cost review","Your commander normally costs three generic and one blue mana. You have cast it twice from the command zone. No other modifiers apply.","What is its cost to cast from there again?",["Five generic and one blue","Seven generic and one blue","Three generic and three blue"],1,"The two prior casts add four generic to the original cost.","https://magic.wizards.com/en/formats/commander"],
        ["lab-ready","Blocking with a new creature","A creature entered under your control during your last turn. It is untapped during the opponent’s combat and otherwise eligible.","May it block an attacker?",["Yes","No","Only if it has haste"],0,"The attack and tap-symbol control-duration restrictions do not apply to blocking.","https://magic.wizards.com/en/keyword-glossary"],
        ["lab-day-night","Shared day/night designation","It is currently night. One player controls no transforming permanents.","Does that player have a separate day designation?",["Yes","No","Only during their upkeep"],1,"Day and night belong to the game, not individual players.","https://magic.wizards.com/en/news/feature/innistrad-midnight-hunt-mechanics"],
        ["lab-ring","Replacing a Ring-bearer","A player has unlocked two Ring abilities and loses their Ring-bearer. Later they are tempted again and choose a new creature.","How many abilities are now unlocked?",["One","Two","Three"],2,"The emblem retains its earlier progress and gains the next ability.","https://magic.wizards.com/en/news/feature/the-lord-of-the-rings-tales-of-middle-earth-mechanics"]
    ].map(([id,title,body,question,choices,answer,explanation,source])=>({id,version:1,level:'Practice',title,body,question,choices,answer,explanation,source:source||rules}));

    // v0.97.0 source-reviewed offline closeout slice.
    entries.push(...[
  {
    "id": "rule-copiable-values",
    "title": "Copiable values",
    "category": "Rules",
    "body": "Copying is not a snapshot of every current value. A source’s counters, tapped status and sticker modifications do not travel with the copy. Check the effect’s exceptions and determine the final characteristics separately. CR 707.2.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "copy effect",
      "clone",
      "copiable values"
    ],
    "related": [
      "rule-continuous-layers",
      "rule-multiple-types"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-continuous-layers",
    "title": "Continuous effects and layers",
    "category": "Rules",
    "body": "Apply copy, control, text, type, color, ability and power/toughness changes in the prescribed layer order. Timestamp and dependency can matter within a layer. Do not assume the latest effect always wins. CR 613.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "layers",
      "timestamp",
      "dependency"
    ],
    "related": [
      "rule-copiable-values",
      "rule-effect-duration"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-multiple-types",
    "title": "Multiple card types",
    "category": "Rules",
    "body": "A permanent can be both an artifact and a creature; it can satisfy effects that look for either type. ManaMeld’s single primary type is a bookkeeping simplification, not an eligibility ruling. CR 205.2b.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "artifact creature",
      "enchantment creature",
      "type line"
    ],
    "related": [
      "rule-copiable-values"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-effect-duration",
    "title": "Continuous effect duration",
    "category": "Rules",
    "body": "Read the actual ending condition. An effect lasting through combat ends after the combat phase, while a turn-limited effect expires during cleanup. Some effects have no fixed end. CR 500.5, 514.2, 611.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "expiry",
      "expiration",
      "until end of turn",
      "until end of combat"
    ],
    "related": [
      "rule-continuous-layers"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-target-recheck",
    "title": "Rechecking targets at resolution",
    "category": "Rules",
    "body": "A target may become illegal between selection and resolution. If every target is illegal, the spell or ability does not resolve. With a remaining legal target, follow the relevant instructions for the legal targets. CR 608.2b.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "illegal target",
      "fizzle",
      "resolution"
    ],
    "related": [
      "rule-copiable-values"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-public-hidden",
    "title": "Public and hidden zones",
    "category": "Rules",
    "body": "Moving between zones normally creates a new game object. Libraries and hands are hidden zones; graveyards are public. Some information, such as face-down exiled cards, remains hidden despite the zone. Do not record hidden card identities on the shared display. CR 400.2, 400.7.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "zone change",
      "hidden information",
      "public zone"
    ],
    "related": [
      "rule-sticker-zones"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-sticker-zones",
    "title": "Stickers across zones",
    "category": "Mechanics",
    "body": "A stickered card keeps its stickers through public zone changes, but loses them when it goes into a hidden zone. Record the sheet slot as available again. Melded or merged objects need separate review. CR 123.5.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "sticker",
      "sheet",
      "zone movement"
    ],
    "related": [
      "rule-sticker-characteristics",
      "rule-public-hidden"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-sticker-characteristics",
    "title": "Sticker characteristics and ownership",
    "category": "Mechanics",
    "body": "Name stickers alter names, ability stickers grant abilities, and power/toughness stickers set base values. Art stickers do not ordinarily change those values. A player cannot sticker someone else’s card. Review actual final stats rather than copying a printed sticker value into current stats. CR 123.",
    "source": "https://magic.wizards.com/en/news/feature/unfinity-release-notes-2022-10-07",
    "aliases": [
      "name sticker",
      "ability sticker",
      "ticket",
      "base power"
    ],
    "related": [
      "rule-sticker-zones",
      "rule-continuous-layers"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Unfinity release notes and November 6, 2026 rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "strategy-threat-review",
    "title": "Threat assessment before interaction",
    "category": "Strategy",
    "body": "Before spending removal, consider what an opponent can accomplish next, which threats your other resources can handle and what happens if you wait. At a multiplayer table, the largest creature is not always the most urgent threat. This is a planning method, not a predicted win rate.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "threat assessment",
      "removal timing",
      "sequencing"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "strategy-resource-trade",
    "title": "Trading resources and sequencing",
    "category": "Strategy",
    "body": "Compare the cost of an action with the resources it protects or gains. For example, playing a land before a main-phase spell may leave more mana available for responses. Check priority and costs rather than assuming a single best sequence.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "resource management",
      "sequencing",
      "value"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 Comprehensive Rules",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-ravnica",
    "title": "Ravnica and the guilds",
    "category": "Lore",
    "body": "Ravnica is a city-covered plane shaped by competing guilds. The guilds link civic roles, magic and politics; their two-color identities help organize the setting. The linked official plane profile introduces this world.",
    "source": "https://magic.wizards.com/en/story/ravnica-plane",
    "aliases": [
      "guildpact",
      "guilds",
      "city plane"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Official plane profile",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-zendikar",
    "title": "Zendikar and the Eldrazi conflict",
    "category": "Lore",
    "body": "Zendikar is known for its dangerous landscapes and abundant mana. The Eldrazi were imprisoned there long before their release threatened the plane. The linked official profile describes that story era rather than asserting the current fate of every character.",
    "source": "https://magic.wizards.com/en/story/zendikar-plane",
    "aliases": [
      "hedrons",
      "eldrazi",
      "plane"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Official plane profile",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  }
]);
    lessons.push(...[
  {
    "id": "card-type-line",
    "version": 1,
    "level": "Beginner",
    "title": "Reading a type line",
    "body": "Types tell you what category an object belongs to; supertypes and subtypes give further classifications. A card may have several types. Check the current official text for printed cards that have received updates.",
    "question": "Can an artifact creature be affected by an effect that applies to artifacts?",
    "choices": [
      "Yes",
      "No",
      "Only on its owner’s turn"
    ],
    "answer": 0,
    "explanation": "It has both types; other restrictions still apply. CR 205.2b.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "public-zone-basics",
    "version": 1,
    "level": "Beginner",
    "title": "Moving between zones",
    "body": "A permanent that leaves the battlefield normally becomes a new object in the destination. Track the actual move and do not carry ordinary counters onto a returned card. Some special rules preserve specific information.",
    "question": "Does a creature that returns from exile normally retain its old counters?",
    "choices": [
      "Yes",
      "No",
      "Only if tapped"
    ],
    "answer": 1,
    "explanation": "The new object is normally distinct. CR 400.7.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "copy-review",
    "version": 1,
    "level": "Advanced",
    "title": "Reviewing a copy effect",
    "body": "Identify the actual source and what becomes a copy. Apply copiable values and then the applicable remaining effects. A current displayed stat may not be a copiable value.",
    "question": "Does the copy automatically gain the source’s marked damage?",
    "choices": [
      "Yes",
      "No",
      "Only for tokens"
    ],
    "answer": 1,
    "explanation": "Marked damage is not a copied characteristic. CR 707.2.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "duration-review",
    "version": 1,
    "level": "Advanced",
    "title": "Checking when effects expire",
    "body": "End-of-combat and end-of-turn durations have different boundaries. Check the actual text and review any other effects that still apply after expiration.",
    "question": "Does an effect lasting until end of combat ordinarily expire at the start of the end-of-combat step?",
    "choices": [
      "Yes",
      "No",
      "Only with no attackers"
    ],
    "answer": 1,
    "explanation": "It expires when the combat phase ends. CR 500.5a.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "sticker-review",
    "version": 1,
    "level": "Intermediate",
    "title": "Tracking stickered cards",
    "body": "Use the correct physical sheet and owner. Stickers stay with cards in public zones, but return to the sheet on movement to a hidden zone. Confirm actual effects and costs.",
    "question": "A stickered card goes into its owner’s hand. What happens to the sticker?",
    "choices": [
      "It remains attached",
      "It returns to its sheet",
      "It becomes a counter"
    ],
    "answer": 1,
    "explanation": "The hand is a hidden zone. CR 123.5.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "threat-review",
    "version": 1,
    "level": "Intermediate",
    "title": "Choosing when to interact",
    "body": "Consider which effects threaten your plan and what mana remains available. Some threats can wait; others may need an immediate response. This is a strategy exercise, not a universal rule.",
    "question": "Which is a useful first step before spending your only removal spell?",
    "choices": [
      "Always destroy the highest-power creature",
      "Review the immediate threat and alternatives",
      "Assume no opponent can respond"
    ],
    "answer": 1,
    "explanation": "Compare the consequences of acting now or later.",
    "source": "https://magic.wizards.com/en/rules"
  }
]);
    scenarios.push(...[
  {
    "id": "lab-copy-counters",
    "version": 1,
    "level": "Practice",
    "title": "Copying an already modified creature",
    "body": "A creature has printed 2/2 stats and three +1/+1 counters. A second creature becomes its copy; no other effects apply.",
    "question": "What is the second creature’s base power and toughness?",
    "choices": [
      "5/5",
      "2/2",
      "3/3"
    ],
    "answer": 1,
    "explanation": "Counters on the source are not part of its copiable values. CR 707.2.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-copy-control",
    "version": 1,
    "level": "Practice",
    "title": "In-place copy and ownership",
    "body": "Your existing tapped creature becomes a copy of an opponent’s untapped creature. The effect does not change control or untap it.",
    "question": "What happens to your existing creature’s tapped status?",
    "choices": [
      "It remains tapped",
      "It untaps",
      "It leaves the battlefield"
    ],
    "answer": 0,
    "explanation": "The in-place copy does not change its tapped status. CR 707.2.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-sticker-graveyard",
    "version": 1,
    "level": "Practice",
    "title": "Stickered card goes to the graveyard",
    "body": "A single ordinary stickered creature card moves from the battlefield to its owner’s graveyard face up.",
    "question": "Does the card keep its stickers?",
    "choices": [
      "No",
      "Yes",
      "Only the art sticker"
    ],
    "answer": 1,
    "explanation": "The graveyard is public and the sticker exception applies. CR 123.5.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-target-partial",
    "version": 1,
    "level": "Practice",
    "title": "One of two targets becomes illegal",
    "body": "An ordinary spell has two creature targets. One leaves the battlefield before resolution; the other remains legal. No special conditions apply.",
    "question": "Does the spell fail to resolve solely because one target is illegal?",
    "choices": [
      "Yes",
      "No",
      "Only if it is an instant"
    ],
    "answer": 1,
    "explanation": "With a legal target remaining, it can resolve as applicable. CR 608.2b.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-multitype",
    "version": 1,
    "level": "Practice",
    "title": "Artifact creature eligibility",
    "body": "An artifact creature is on the battlefield. A spell targets an artifact, with no other restrictions.",
    "question": "Does the creature type prevent it from being selected?",
    "choices": [
      "Yes",
      "No",
      "Only if untapped"
    ],
    "answer": 1,
    "explanation": "Both types apply; check other restrictions separately. CR 205.2b.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-duration-cleanup",
    "version": 1,
    "level": "Practice",
    "title": "End step and temporary copy",
    "body": "An ordinary copy effect lasts until end of turn. The end step begins and no other effect applies.",
    "question": "Has the copy effect already expired?",
    "choices": [
      "Yes",
      "No",
      "Only if the source left"
    ],
    "answer": 1,
    "explanation": "The ordinary end-of-turn expiration occurs at cleanup. CR 514.2.",
    "source": "https://magic.wizards.com/en/rules"
  }
]);
entries.push(...[
  {
    "id": "format-legacy",
    "title": "Legacy",
    "category": "Formats",
    "body": "Nonrotating constructed play with a broad historical card pool. Prepare at least sixty main-deck cards and check the current banned list; the ordinary sideboard maximum is fifteen.",
    "source": "https://magic.wizards.com/en/formats/legacy",
    "aliases": [
      "eternal",
      "legacy deck"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "format-vintage",
    "title": "Vintage",
    "category": "Formats",
    "body": "Vintage allows a broad historical card pool but restricts some powerful cards to one copy across deck and sideboard. Verify the current restricted and banned lists separately.",
    "source": "https://magic.wizards.com/en/formats/vintage",
    "aliases": [
      "eternal",
      "restricted list"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "format-oathbreaker",
    "title": "Oathbreaker",
    "category": "Formats",
    "body": "A sixty-card singleton multiplayer deck includes a planeswalker leader and a signature instant or sorcery. The signature spell has its own casting conditions and tax. Review the current rules and bans before play.",
    "source": "https://magic.wizards.com/en/formats/oathbreaker",
    "aliases": [
      "signature spell",
      "oathbreaker deck"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "format-planechase-setup",
    "title": "Planechase setup",
    "category": "Formats",
    "body": "Agree on the planar deck arrangement before play. Plane cards and the planar die introduce shared effects; handle revealed cards and their instructions at the table.",
    "source": "https://magic.wizards.com/en/formats/planechase",
    "aliases": [
      "planar deck",
      "chaos roll"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "format-archenemy-commander",
    "title": "Archenemy Commander",
    "category": "Formats",
    "body": "An asymmetric Commander variant places one archenemy against a team. Agree on the variant and scheme deck before the game; do not apply ordinary free-for-all assumptions.",
    "source": "https://magic.wizards.com/en/formats/archenemy-commander",
    "aliases": [
      "scheme deck",
      "archenemy"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "format-emperor",
    "title": "Emperor",
    "category": "Formats",
    "body": "Emperor uses two or more teams of three, with a central emperor and flanking generals. Range of influence and attack restrictions matter. Use the official variant rules, not unrestricted free-for-all targeting.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "generals",
      "range of influence"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "color-white-strategy",
    "title": "White color philosophy",
    "category": "Strategy",
    "body": "White emphasizes order and cooperation. Deck plans may use coordinated creatures, protective effects and rules that apply to everyone. A color theme is not a legality rule.",
    "source": "https://magic.wizards.com/en/news/making-magic/pie-fights-2016-11-14",
    "aliases": [
      "white mana",
      "order"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "color-blue-strategy",
    "title": "Blue color philosophy",
    "category": "Strategy",
    "body": "Blue seeks improvement through knowledge and planning. Typical approaches include drawing cards, reacting to threats and shaping the pace of play.",
    "source": "https://magic.wizards.com/en/news/making-magic/pie-fights-2016-11-14",
    "aliases": [
      "blue mana",
      "knowledge"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "color-black-strategy",
    "title": "Black color philosophy",
    "category": "Strategy",
    "body": "Black emphasizes ambition and personal agency. Some strategies exchange life or other resources for an advantage; compare the cost with the actual payoff.",
    "source": "https://magic.wizards.com/en/news/making-magic/pie-fights-2016-11-14",
    "aliases": [
      "black mana",
      "ambition"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "color-red-strategy",
    "title": "Red color philosophy",
    "category": "Strategy",
    "body": "Red emphasizes freedom and emotion. Fast pressure and immediate effects can exploit openings, but spending every resource at once may leave no follow-up.",
    "source": "https://magic.wizards.com/en/news/making-magic/pie-fights-2016-11-14",
    "aliases": [
      "red mana",
      "freedom"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "color-green-strategy",
    "title": "Green color philosophy",
    "category": "Strategy",
    "body": "Green emphasizes growth and acceptance of nature. Strategies often develop mana and creatures over time; consider how the deck survives disruption.",
    "source": "https://magic.wizards.com/en/news/making-magic/pie-fights-2016-11-14",
    "aliases": [
      "green mana",
      "growth"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-controller-departs",
    "title": "Controller leaves the game",
    "category": "Rules",
    "body": "If a player leaves, owned objects leave as well. For surviving owners’ permanents, determine which control effects end and who controls the object afterward; exile applies when the departed player would still control it. Do not assume ownership determines control. See CR 800.4a.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "concede",
      "departed controller"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-team-turns",
    "title": "Shared team turns",
    "category": "Rules",
    "body": "In the shared-team-turn option, teammates take a turn together. Individual decisions and resources still matter; check the variant before treating all resources as shared. See CR 805 and 810.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "team priority",
      "shared turns"
    ],
    "related": ["rule-depart-next-turn", "rule-effect-duration"],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-control-expiry",
    "title": "Temporary control effects",
    "category": "Rules",
    "body": "When a control-changing effect ends, determine the controller from the remaining applicable effects. It is not always the owner or the immediately previous controller. See CR 611 and 613.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "control layer",
      "control duration"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-colorless-cost",
    "title": "Colorless and generic costs",
    "category": "Rules",
    "body": "A generic mana requirement can be paid with mana of any type; the colorless symbol requires specifically colorless mana. See CR 107.4.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "generic mana",
      "colorless mana"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-face-down",
    "title": "Face-down information",
    "category": "Rules",
    "body": "Follow the permission to look at a face-down object and the particular effect that placed it there. Do not expose private identity merely because a public marker exists. See CR 708.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "hidden information",
      "face down"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "November 6, 2026 rules or publisher format/design reference",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  }
]);
lessons.push(...[
  {
    "id": "learn-color-cost",
    "version": 1,
    "level": "Beginner",
    "title": "Paying mana requirements",
    "body": "A generic requirement can use any mana type. A colorless symbol requires colorless mana.",
    "question": "Can red mana pay a specifically colorless requirement?",
    "choices": [
      "Yes",
      "No",
      "Only on your turn"
    ],
    "answer": 1,
    "explanation": "Generic and colorless requirements are different. CR 107.4.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "learn-color-strategy",
    "version": 1,
    "level": "Intermediate",
    "title": "Choosing a color strategy",
    "body": "Color philosophies suggest strengths and tradeoffs. Your actual card choices and format determine what a deck can do.",
    "question": "Does a deck’s color alone prove its strategy?",
    "choices": [
      "Yes",
      "No",
      "Only in Commander"
    ],
    "answer": 1,
    "explanation": "A color suggests themes, not an exact deck plan.",
    "source": "https://magic.wizards.com/en/news/making-magic/pie-fights-2016-11-14"
  },
  {
    "id": "learn-legacy-vintage",
    "version": 1,
    "level": "Intermediate",
    "title": "Legacy and Vintage restrictions",
    "body": "Both formats use broad historical pools. Vintage includes a restricted list alongside bans; verify current lists before play.",
    "question": "What does a restricted Vintage card normally mean?",
    "choices": [
      "No copies allowed",
      "One copy across deck and sideboard",
      "Four copies in each"
    ],
    "answer": 1,
    "explanation": "Restriction limits copies rather than banning the card.",
    "source": "https://magic.wizards.com/en/formats/vintage"
  },
  {
    "id": "learn-oathbreaker",
    "version": 1,
    "level": "Intermediate",
    "title": "Oathbreaker setup",
    "body": "The leader is a planeswalker; the signature spell is a separate instant or sorcery. They are included in the sixty-card total.",
    "question": "Are these two cards added on top of sixty?",
    "choices": [
      "Yes",
      "No",
      "Only in a team game"
    ],
    "answer": 1,
    "explanation": "They are part of the total.",
    "source": "https://magic.wizards.com/en/formats/oathbreaker"
  },
  {
    "id": "learn-control-expiry",
    "version": 1,
    "level": "Advanced",
    "title": "When temporary control ends",
    "body": "A temporary control effect expires. Check all remaining control-changing effects before recording the current controller.",
    "question": "Must the permanent always return to its owner?",
    "choices": [
      "Yes",
      "No",
      "Only if tapped"
    ],
    "answer": 1,
    "explanation": "Other control effects may still apply. CR 613.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "learn-team-departure",
    "version": 1,
    "level": "Advanced",
    "title": "Reviewing a departed controller",
    "body": "Resolve actual multiplayer departure rules before recording changes. A surviving owner’s permanent may change control or be exiled.",
    "question": "Should you automatically return every borrowed permanent to its owner?",
    "choices": [
      "Yes",
      "No",
      "Only creatures"
    ],
    "answer": 1,
    "explanation": "Resolve remaining control effects first. CR 800.4a.",
    "source": "https://magic.wizards.com/en/rules"
  }
]);
scenarios.push(...[
  {
    "id": "lab-depart-control",
    "version": 1,
    "level": "Practice",
    "title": "Departure with remaining control effect",
    "body": "A player leaves. A surviving player owns a permanent they controlled; after removing the departed player’s effect another player controls it.",
    "question": "What should the record show?",
    "choices": [
      "The surviving controller",
      "Always the owner",
      "Always exile"
    ],
    "answer": 0,
    "explanation": "Record the actual remaining controller. CR 800.4a.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-depart-exile",
    "version": 1,
    "level": "Practice",
    "title": "Departure without surviving controller",
    "body": "A surviving player owns a permanent that entered under the departed player’s control and no remaining effect gives anyone else control.",
    "question": "What happens in this ordinary case?",
    "choices": [
      "It goes to its owner’s hand",
      "It is exiled",
      "It stays under the departed player"
    ],
    "answer": 1,
    "explanation": "The object is exiled under CR 800.4a.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-colorless-cost",
    "version": 1,
    "level": "Practice",
    "title": "A specifically colorless cost",
    "body": "A player has two blue mana and one colorless mana. An ordinary cost requires one colorless mana and two generic mana.",
    "question": "Can they pay this cost?",
    "choices": [
      "No",
      "Yes",
      "Only with three colorless mana"
    ],
    "answer": 1,
    "explanation": "Use colorless for its symbol and blue for generic. CR 107.4.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-shared-turn",
    "version": 1,
    "level": "Practice",
    "title": "Shared turn versus shared resources",
    "body": "Two teammates share a turn. A card asks one player to spend mana. No special permission is present.",
    "question": "Can the teammate spend their mana instead just because turns are shared?",
    "choices": [
      "Yes",
      "No",
      "Only on upkeep"
    ],
    "answer": 1,
    "explanation": "Shared turns do not pool mana. CR 805.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-hidden-face",
    "version": 1,
    "level": "Practice",
    "title": "Private face-down identity",
    "body": "A card is exiled face down and no effect grants another player permission to look.",
    "question": "Should the other player record its identity in shared history?",
    "choices": [
      "Yes",
      "No",
      "Only if asked"
    ],
    "answer": 1,
    "explanation": "Do not expose information the player is not allowed to see. CR 406 and 708.",
    "source": "https://magic.wizards.com/en/rules"
  },
  {
    "id": "lab-effect-expiry-control",
    "version": 1,
    "level": "Practice",
    "title": "Two control effects",
    "body": "A temporary control effect ends while another applicable control effect remains.",
    "question": "What determines the current controller?",
    "choices": [
      "The remaining applicable effects",
      "The oldest player",
      "Always the card owner"
    ],
    "answer": 0,
    "explanation": "Review the remaining control effects. CR 613.",
    "source": "https://magic.wizards.com/en/rules"
  }
]);

    // v0.99.0: original, source-reviewed, era-labeled content.
    entries.push(...[
  {
    "id": "lore-innistrad",
    "title": "Innistrad",
    "category": "Lore",
    "body": "Historical setting overview: Innistrad uses gothic horror as its central setting. Its people have long faced vampires, werewolves and other dangers. The Avacyn-era church was associated with protection from these threats.",
    "source": "https://magic.wizards.com/en/story/innistrad-plane",
    "aliases": [
      "gothic horror",
      "avacyn"
    ],
    "related": [
      "lore-sorin",
      "lore-liliana",
      "set-midnight-hunt"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Official plane profile, Avacyn era",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-sorin",
    "title": "Sorin Markov",
    "category": "Lore",
    "body": "Historical overview: Sorin is an ancient vampire associated with Innistrad. His interventions sought to keep human populations and the predators that rely on them in balance. This describes his historical role, not his latest status.",
    "source": "https://magic.wizards.com/en/story/sorin-markov-planeswalker",
    "aliases": [
      "vampire",
      "markov"
    ],
    "related": [
      "lore-innistrad"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Official character profile",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-liliana",
    "title": "Liliana Vess",
    "category": "Lore",
    "body": "Origins era: trained in healing on Dominaria, Liliana later pursued necromancy, including during time spent on Innistrad. Her story explores the consequences of her pursuit of power.",
    "source": "https://magic.wizards.com/en/news/feature/worlds-magic-origins-2015-07-09",
    "aliases": [
      "necromancy",
      "healer"
    ],
    "related": [
      "lore-dominaria",
      "lore-innistrad"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Magic Origins, 2015",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-theros",
    "title": "Theros",
    "category": "Lore",
    "body": "Classical myth setting: the people of Theros live among divine powers and dangerous creatures. City-states such as Meletis represent mortal civilization and learning in a world shaped by the gods.",
    "source": "https://magic.wizards.com/en/story/theros-plane",
    "aliases": [
      "myth",
      "meletis",
      "gods"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Official plane profile",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-amonkhet",
    "title": "Amonkhet",
    "category": "Lore",
    "body": "Bolas-era setting: a desert civilization centered on trials and a promised afterlife was manipulated by Nicol Bolas. Later stories describe reconstruction, so this historical premise is not a description of the plane at every point in time.",
    "source": "https://magic.wizards.com/en/story/amonkhet-plane",
    "aliases": [
      "bolas",
      "trials",
      "desert"
    ],
    "related": [
      "set-aetherdrift"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Bolas-era plane profile",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-avishkar",
    "title": "Avishkar (formerly Kaladesh)",
    "category": "Lore",
    "body": "Post-revolution setting: the plane formerly called Kaladesh has been renamed Avishkar. Aether powers inventions and is also part of the natural environment. Older stories use the former name; these are not two separate planes.",
    "source": "https://magic.wizards.com/en/story/avishkar-plane",
    "aliases": [
      "kaladesh",
      "aether",
      "consulate"
    ],
    "related": [
      "set-aetherdrift"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Official post-renaming plane profile",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-ixalan",
    "title": "Ixalan and Orazca",
    "category": "Lore",
    "body": "Original Ixalan story era: explorers and rival factions pursued Orazca, a hidden city associated with the Immortal Sun. Later stories explore civilizations beneath the surface as well as the original setting.",
    "source": "https://magic.wizards.com/en/news/feature/planeswalkers-guide-to-the-lost-caverns-of-ixalan",
    "aliases": [
      "orazca",
      "immortal sun",
      "oltec"
    ],
    "related": [
      "set-lost-caverns"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Lost Caverns guide, 2023",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "lore-tarkir",
    "title": "Tarkir timelines",
    "category": "Lore",
    "body": "Tarkir block era: Sarkhan Vol traveled into the past and changed events involving Ugin. The altered history differs from the original clan setting; identify the relevant timeline when reading the stories.",
    "source": "https://magic.wizards.com/en/news/magic-story/story-tarkir-block-2015-04-29",
    "aliases": [
      "sarkhan",
      "ugin",
      "dragons"
    ],
    "related": [
      "set-dragonstorm"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "Tarkir block recap, 2015",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "set-midnight-hunt",
    "title": "Innistrad: Midnight Hunt (set)",
    "category": "Sets & history",
    "body": "A 2021 return to Innistrad and its gothic-horror themes. Consult the publisher product page for the release and story material; the set name alone does not establish present-day format legality.",
    "source": "https://magic.wizards.com/en/products/midnight-hunt",
    "aliases": [
      "midnight hunt",
      "innistrad",
      "2021"
    ],
    "related": [
      "lore-innistrad"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "2021 product page",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "set-lost-caverns",
    "title": "The Lost Caverns of Ixalan (set)",
    "category": "Sets & history",
    "body": "A 2023 release exploring the world beneath Ixalan, with dinosaurs and ancient civilizations as central themes. Read the official release material for exact card rules and check current format eligibility separately.",
    "source": "https://magic.wizards.com/en/products/the-lost-caverns-of-ixalan",
    "aliases": [
      "lci",
      "ixalan",
      "2023"
    ],
    "related": [
      "lore-ixalan"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "2023 product page",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "set-dragonstorm",
    "title": "Tarkir: Dragonstorm (set)",
    "category": "Sets & history",
    "body": "A 2025 return to Tarkir centered on dragons and clans. The official product page is an entry point for the release; earlier Tarkir stories belong to distinct fictional eras.",
    "source": "https://magic.wizards.com/en/products/tarkir-dragonstorm",
    "aliases": [
      "tdm",
      "tarkir",
      "2025"
    ],
    "related": [
      "lore-tarkir"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "2025 product page",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "set-aetherdrift",
    "title": "Aetherdrift (set)",
    "category": "Sets & history",
    "body": "A 2025 release built around racing across multiple worlds. The Ghirapur Grand Prix includes Avishkar, Amonkhet and Muraganda. This is a product overview, not a list of currently legal cards.",
    "source": "https://magic.wizards.com/en/news/feature/planeswalkers-guide-to-aetherdrift-part-1",
    "aliases": [
      "dft",
      "race",
      "2025"
    ],
    "related": [
      "lore-avishkar",
      "lore-amonkhet"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "2025 setting guide",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "set-wilds-eldraine",
    "title": "Wilds of Eldraine (set)",
    "category": "Sets & history",
    "body": "A 2023 return to the fairy-tale setting of Eldraine. Its story concerns a magical sleep spreading across the land. Refer to the official release notes for mechanics and current format sources for legality.",
    "source": "https://magic.wizards.com/en/products/wilds-of-eldraine",
    "aliases": [
      "woe",
      "eldraine",
      "2023"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "2023 product page",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-cleanup-pools",
    "title": "Prevention pools at cleanup",
    "category": "Rules",
    "body": "A finite prevention effect that lasts only for the current turn expires during cleanup. A separately agreed next-turn bookkeeping duration is not the same. Review remaining prevention and actual damage at the table.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "prevention expiry",
      "cleanup shield"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "CR 514.2, 615.7",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-simple-control-return",
    "title": "Simple temporary control",
    "category": "Rules",
    "body": "When a temporary control effect ends, the remaining applicable control effects determine the controller. Only use a simple scheduled return when the prior controller is known to regain control; overlapping effects and departures require review.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "temporary controller",
      "cleanup return"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "CR 514.2, 611, 613.1b, 800.4",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-depart-priority",
    "title": "Priority after departure",
    "category": "Rules",
    "body": "When a player leaves with priority, priority moves to the next participating player in turn order. If the departed player was active, the rest of that turn can continue without an active player. Team and other variant exceptions require separate review.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "departed priority",
      "active player leaves"
    ],
    "related": [],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "CR 800.4a, 800.4j",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  }
]);
    lessons.push(...[
  {
    "id": "learn-cleanup-pool",
    "version": 1,
    "level": "Intermediate",
    "title": "Finite prevention and cleanup",
    "body": "A prevention effect with a current-turn duration may have unused capacity when cleanup arrives.",
    "question": "Should the unused capacity carry into the next turn?",
    "choices": [
      "Yes",
      "No",
      "Only if it protects a player"
    ],
    "answer": 1,
    "explanation": "The current-turn effect expires at cleanup.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  },
  {
    "id": "learn-isolated-control",
    "version": 1,
    "level": "Intermediate",
    "title": "Reviewing a temporary control return",
    "body": "When a simple temporary control effect expires, record the actual remaining controller.",
    "question": "Can ownership alone determine the controller after expiry?",
    "choices": [
      "Yes",
      "No",
      "Only for artifacts"
    ],
    "answer": 1,
    "explanation": "Check remaining effects; owner and controller can differ.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  },
  {
    "id": "learn-plane-era",
    "version": 1,
    "level": "Intermediate",
    "title": "Reading Magic lore by era",
    "body": "Official stories may describe different eras of the same world. Kaladesh was later renamed Avishkar.",
    "question": "Do these names identify two separate planes?",
    "choices": [
      "Yes",
      "No",
      "Only in Commander"
    ],
    "answer": 1,
    "explanation": "They name the same plane in different historical contexts.",
    "source": "https://magic.wizards.com/en/story/avishkar-plane",
    "reviewed": "2026-12-04"
  },
  {
    "id": "learn-set-era",
    "version": 1,
    "level": "Intermediate",
    "title": "Sets and fictional chronology",
    "body": "A set release date describes the real publication, not necessarily when fictional events happen.",
    "question": "Can a new set tell an older story?",
    "choices": [
      "Yes",
      "No",
      "Only a reprint"
    ],
    "answer": 0,
    "explanation": "The Brothers’ War revisits ancient Dominaria.",
    "source": "https://magic.wizards.com/en/products/the-brothers-war",
    "reviewed": "2026-12-04"
  }
]);
    scenarios.push(...[
  {
    "id": "lab-cleanup-pool",
    "version": 1,
    "level": "Practice",
    "title": "Unused prevention capacity",
    "body": "A reviewed prevention pool prevents damage this turn and has two points left as cleanup arrives.",
    "question": "What happens to those two points?",
    "choices": [
      "They expire",
      "They protect next turn",
      "They become life"
    ],
    "answer": 0,
    "explanation": "CR 514.2 ends the current-turn effect.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  },
  {
    "id": "lab-return-interrupted",
    "version": 1,
    "level": "Practice",
    "title": "Interrupted temporary control",
    "body": "A simple recorded temporary control return was scheduled, but a new control effect changed the controller before cleanup.",
    "question": "Should the app blindly restore the earlier controller?",
    "choices": [
      "Yes",
      "No",
      "Only if tapped"
    ],
    "answer": 1,
    "explanation": "Review the remaining applicable control effects.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  },
  {
    "id": "lab-depart-priority",
    "version": 1,
    "level": "Practice",
    "title": "Priority when a player leaves",
    "body": "In an ordinary free-for-all, a player with priority concedes. Two other players remain.",
    "question": "Who receives priority?",
    "choices": [
      "The next remaining player in turn order",
      "The player with the most life",
      "Always the active player"
    ],
    "answer": 0,
    "explanation": "CR 800.4a covers this immediate handoff.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  },
  {
    "id": "lab-set-legality",
    "version": 1,
    "level": "Practice",
    "title": "Set ownership versus legality",
    "body": "A card comes from an old set and has a more recent printing.",
    "question": "Does the old set symbol alone determine legality in every format?",
    "choices": [
      "Yes",
      "No",
      "Only for tokens"
    ],
    "answer": 1,
    "explanation": "Check current format rules, exact card identity and restrictions.",
    "source": "https://magic.wizards.com/en/formats",
    "reviewed": "2026-12-04"
  }
]);

    // v0.100.0: source-reviewed timing and team-priority references.
    entries.push(...[
  {
    "id": "rule-depart-next-turn",
    "title": "Duration after a departed player’s next turn",
    "category": "Rules",
    "body": "A duration tied to a departed player’s next turn is tracked until that turn would ordinarily have started. It is not automatically shortened to the departure itself. In a shared turn, the selected surviving teammate uses the actual team step; a departed teammate’s duration ends at the would-be team turn start. Review the physical turn order and exact effect.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "departed turn duration",
      "would-be turn"
    ],
    "related": [
      "rule-team-turns",
      "rule-depart-priority",
      "rule-effect-duration"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "CR 800.4k/m and 805.8–9",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-cleanup-exception",
    "title": "Exceptional cleanup priority",
    "category": "Rules",
    "body": "Most cleanup steps have no priority. If the cleanup check produces state-based actions or waiting triggers, players can get priority and a further cleanup follows once appropriate. Handle this unusual case manually.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "additional cleanup",
      "cleanup triggers"
    ],
    "related": [
      "rule-cleanup-pools",
      "rule-depart-priority"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "CR 514.3a",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-immediate-result",
    "title": "Concessions and immediate results",
    "category": "Rules",
    "body": "A concession takes effect immediately, even while another action is pending. A remaining player whose opponents are all gone wins at once in ordinary play; unusual variants need their own result rules.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "concession timing",
      "last opponent"
    ],
    "related": [
      "rule-depart-priority",
      "rule-team-turns"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "CR 104.1–3, 800.4",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  },
  {
    "id": "rule-team-pass",
    "title": "Team priority and responses",
    "category": "Rules",
    "body": "With shared team turns, a team passes only once its members are done taking actions. A recorded representative is not the only teammate permitted to respond. After consecutive passes, resolve the appropriate top object or move to the next step at the table.",
    "source": "https://magic.wizards.com/en/rules",
    "aliases": [
      "team passes",
      "shared priority"
    ],
    "related": [
      "rule-team-turns",
      "rule-depart-priority"
    ],
    "tools": [],
    "reviewed": "2026-12-04",
    "revision": "CR 805.5, 117.4",
    "version": 1,
    "editorialStatus": "Reviewed educational summary"
  }
]);
    lessons.push(...[
  {
    "id": "learn-depart-next-turn",
    "version": 1,
    "level": "Advanced",
    "title": "Departed-player duration",
    "body": "A continuous effect lasts until a certain player’s next turn. That player leaves before that turn begins.",
    "question": "Which boundary should be reviewed?",
    "choices": [
      "The departure itself",
      "The point their next turn would have started",
      "The end of the entire match"
    ],
    "answer": 1,
    "explanation": "Rule 800.4m specifies the would-be turn boundary. The app does not infer the card effect.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  },
  {
    "id": "learn-team-priority-pass",
    "version": 1,
    "level": "Intermediate",
    "title": "Passing as a team",
    "body": "Two teammates share priority. One has no action, but the other wants to respond.",
    "question": "Has the team passed?",
    "choices": [
      "Yes",
      "No",
      "Only if the active seat passed"
    ],
    "answer": 1,
    "explanation": "Shared-turn priority belongs to the team, not just the recorded representative.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  }
]);
    scenarios.push(...[
  {
    "id": "lab-cleanup-exception",
    "version": 1,
    "level": "Practice",
    "title": "A trigger during cleanup",
    "body": "Cleanup produces a waiting triggered ability and a further priority window is required.",
    "question": "Is the next turn necessarily immediate?",
    "choices": [
      "Yes",
      "No, review the extra cleanup sequence",
      "Only in two-player games"
    ],
    "answer": 1,
    "explanation": "Rule 514.3a calls for an additional cleanup after the applicable priority cycle.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  },
  {
    "id": "lab-last-opponent",
    "version": 1,
    "level": "Practice",
    "title": "Concession while a spell waits",
    "body": "In an ordinary duel, the last opponent concedes with a spell still recorded on the stack.",
    "question": "Must that spell resolve before the game can end?",
    "choices": [
      "Yes",
      "No",
      "Only if it deals damage"
    ],
    "answer": 1,
    "explanation": "The game ends on the applicable immediate win; do not resolve a fictitious further spell.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04"
  }
]);
    // v0.101.0: reviewed team attribution and exceptional cleanup.
    entries.push(...[
  {
    "id": "rule-team-win-attribution",
    "title": "Winning after a teammate leaves",
    "category": "Rules",
    "body": "In an ordinary multiplayer team game, the last team with a participant still playing wins as a team. Every original member of that team receives the win, including members who previously lost. A house-rule result policy can differ. Do not confuse departure status with the final team result.",
    "aliases": [
      "team victory",
      "departed teammate win"
    ],
    "related": [
      "rule-immediate-result",
      "rule-team-turns"
    ],
    "tools": [],
    "revision": "CR 104.2c, 104.3g",
    "editorialStatus": "Reviewed educational summary",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  },
  {
    "id": "rule-repeat-cleanup",
    "title": "Repeating the cleanup step",
    "category": "Rules",
    "body": "If cleanup produces a state-based action or waiting trigger, review the physical actions and priority. After the recorded stack is empty and everyone has passed in succession, another cleanup takes place in the same turn. Repeat the exception if it occurs again. Do not skip the next cleanup or infer a trigger from a card name.",
    "aliases": [
      "repeat cleanup",
      "cleanup pass cycle"
    ],
    "related": [
      "rule-cleanup-exception",
      "rule-cleanup-pools"
    ],
    "tools": [],
    "revision": "CR 514.1–3a",
    "editorialStatus": "Reviewed educational summary",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  }
]);
    lessons.push(...[
  {
    "id": "learn-whole-team-win",
    "level": "Intermediate",
    "title": "Team result and departure",
    "body": "A player loses during a team game. Their teammate later becomes the only player still in the game.",
    "question": "In ordinary team play, who receives the final win?",
    "choices": [
      "Only the survivor",
      "Both members of the surviving team",
      "No one"
    ],
    "answer": 1,
    "explanation": "The winning team includes earlier departed teammates. The departure record remains a separate fact.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  }
]);
    scenarios.push(...[
  {
    "id": "lab-cleanup-repeat",
    "level": "Practice",
    "title": "A response resets cleanup passes",
    "body": "During exceptional cleanup, one participant passes, then another adds a response. The response resolves later.",
    "question": "What must occur before moving to the next cleanup?",
    "choices": [
      "Reuse the earlier pass",
      "Record a new complete pass cycle with the stack empty",
      "Start the next turn immediately"
    ],
    "answer": 1,
    "explanation": "A new action interrupts consecutive passing; another cleanup follows the empty-stack pass cycle.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  }
]);
    entries.push(...[
  {
    "id": "rule-public-reentry-object",
    "title": "Returning from a public zone",
    "category": "Rules",
    "body": "A card returning from exile, graveyard or the command zone is normally a new object. Do not carry its old battlefield counters, damage, or attached effects forward. Stickers remain on the card during public-zone changes. A commander owner may choose the command zone at the appropriate state-based check after graveyard or exile entry, or instead of hand or library. A command-zone cast is counted separately from battlefield entry. Review actual entry counters and any card-specific exceptions separately.",
    "aliases": [
      "public zone reentry",
      "new object"
    ],
    "related": [
      "rule-sticker-zones",
      "rule-sticker-characteristics"
    ],
    "tools": [],
    "revision": "CR 400.7, 122.2, 123.5, 903.8, 903.9",
    "editorialStatus": "Reviewed educational summary",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  }
]);
    lessons.push(...[
  {
    "id": "learn-departed-duration",
    "level": "Intermediate",
    "title": "A departed player’s next turn",
    "body": "A resolved effect prevents a surviving player from gaining life until another player’s next turn. That other player leaves the game.",
    "question": "When does the restriction end?",
    "choices": [
      "Immediately on departure",
      "At the time that player would begin their next turn",
      "Never"
    ],
    "answer": 1,
    "explanation": "The would-be turn boundary still ends this duration. Extra turns and actual turn order matter.",
    "related": ["rule-depart-next-turn", "rule-effect-duration"],
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  }
]);
    scenarios.push(...[
  {
    "id": "lab-public-reentry-object",
    "level": "Practice",
    "title": "Review a returning card",
    "body": "A stickered creature had two counters before it was exiled. It now returns with one actual entry counter.",
    "question": "Which state should be recorded?",
    "choices": [
      "Reuse the old object with three counters",
      "A new object with its retained sticker and one actual entry counter",
      "Remove the sticker because it left the battlefield"
    ],
    "answer": 1,
    "explanation": "The card normally becomes a new object; its public-zone sticker persists, while entry counters reflect the actual outcome.",
    "related": ["rule-public-reentry-object", "rule-sticker-zones", "rule-entry-loyalty-defense"],
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  }
]);
    entries.push(...[
  {
    "id": "rule-entry-loyalty-defense",
    "title": "Actual entry loyalty and defense",
    "category": "Rules",
    "body": "A planeswalker or battle normally gets entry counters from its printed loyalty or defense, modified by applicable effects. Returning from a public zone creates a new object, so record the actual new counters rather than the old total. A Siege also needs its actual opposing protector.",
    "aliases": [
      "loyalty entry",
      "defense entry",
      "Siege protector"
    ],
    "related": [
      "rule-public-reentry-object"
    ],
    "tools": [],
    "revision": "CR 306.5b, 310.4b, 310.9a, 310.12a, 400.7",
    "editorialStatus": "Reviewed educational summary",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  }
]);
    lessons.push(...[
  {
    "id": "learn-siege-reentry",
    "level": "Intermediate",
    "title": "A Siege returns",
    "body": "A Siege previously had two defense counters when it left the battlefield. It returns with five actual defense counters after replacement effects. Its controller chooses an eligible opposing protector.",
    "question": "What should you record for its new battlefield object?",
    "choices": [
      "Two old counters and old protector",
      "Five actual defense counters and the chosen protector",
      "Seven counters"
    ],
    "answer": 1,
    "explanation": "The returning object has fresh entry state. Do not add old counters or assume the old protector remains.",
    "source": "https://magic.wizards.com/en/rules",
    "reviewed": "2026-12-04",
    "version": 1
  }
]);
    // Reviewed residual format and mechanic references.
    entries.push(...[
    {
        "id": "format-cube",
        "title": "Cube Draft",
        "category": "Formats",
        "body": "A curated reusable card pool supplies draft packs. In an ordinary draft duel, build at least 40 cards from the drafted pool and agreed basic lands. Card availability, pack structure and special rules depend on the cube organizer. Select Cube Draft in setup or use custom rules for special variants.",
        "aliases": [
            "cube",
            "cube drafting"
        ],
        "related": [
            "format-legality"
        ],
        "tools": [
            "probability"
        ],
        "revision": "Publisher casual format guide",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/news/feature/casual-formats-2008-08-11",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "format-canadian-highlander",
        "title": "Canadian Highlander",
        "category": "Formats",
        "body": "A community-run two-player format with 20 starting life, a minimum of 100 cards, singleton construction with exceptions, no commander or sideboard, and a 10-point deck limit. Check the current points and banned lists at the council website; a bigger deck does not grant more points. ManaMeld reviews structure only.",
        "aliases": [
            "canlander",
            "highlander",
            "points list"
        ],
        "related": [
            "format-legality"
        ],
        "tools": [
            "probability"
        ],
        "revision": "Council points list and 2026 primer",
        "editorialStatus": "Reviewed community format summary",
        "source": "https://canadianhighlander.ca/points-list/",
        "reviewed": "2026-12-04",
        "version": 1,
        "authority": "community"
    },
    {
        "id": "format-premodern",
        "title": "Premodern",
        "category": "Formats",
        "body": "A community constructed format based on the Fourth Edition through Scourge era. It uses contemporary game rules and its own set eligibility and ban list, with the ordinary constructed 60-card minimum and up to 15 sideboard cards. Check the format authority for eligible reprints and current bans.",
        "aliases": [
            "old frame",
            "premodern format"
        ],
        "related": [
            "format-legality"
        ],
        "tools": [
            "probability"
        ],
        "revision": "Community format rules",
        "editorialStatus": "Reviewed community format summary",
        "source": "https://premodernmagic.com/",
        "reviewed": "2026-12-04",
        "version": 1,
        "authority": "community"
    },
    {
        "id": "format-pauper-commander",
        "title": "Pauper Commander",
        "category": "Formats",
        "body": "The community format uses 30 starting life and a loss threshold of 16 combat damage from one commander. The commander can be an uncommon creature, Vehicle or Spacecraft and need not be legendary. The other cards must meet common-rarity and color-identity restrictions. Review exceptions and current bans with the format authority; ManaMeld records commander damage, not rarity eligibility.",
        "aliases": [
            "pdh",
            "pauper edh",
            "pauper commander damage"
        ],
        "related": [
            "format-legality"
        ],
        "tools": [
            "probability"
        ],
        "revision": "PDH Home Base rules",
        "editorialStatus": "Reviewed community format summary",
        "source": "https://pdhhomebase.com/rules/",
        "reviewed": "2026-12-04",
        "version": 1,
        "authority": "community"
    },
    {
        "id": "format-archenemy-classic",
        "title": "Classic Archenemy",
        "category": "Formats",
        "body": "One archenemy begins at 40 life against a team whose members each start at 20. The archenemy takes the first turn and draws normally; the other team shares turns but not life. The archenemy uses a physical scheme deck of at least 20 cards with no more than two copies per scheme. The remaining heroes continue if one loses. Use the guided Classic Archenemy setup after adding three to eight players, with the archenemy in seat one. Review actual scheme outcomes and exceptions manually; ManaMeld does not automate the full variant.",
        "aliases": [
            "archenemy",
            "classic schemes",
            "supervillain rumble"
        ],
        "related": [
            "format-legality"
        ],
        "tools": [],
        "revision": "Publisher Archenemy guide",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/formats/archenemy",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-banding",
        "title": "Banding",
        "category": "Keywords",
        "body": "Attackers can form a band under the banding rules and must attack the same defender. A creature blocking one member may block the whole band. Banding can change which player assigns an opposing creature’s damage. Use reviewed actual combat assignments; the ordinary planner does not adjudicate bands.",
        "aliases": [
            "bands with other"
        ],
        "related": [],
        "tools": [],
        "revision": "CR 702.22",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-goad",
        "title": "Goad",
        "category": "Mechanics",
        "body": "Goad creates attack requirements until the relevant source controller’s next turn. If able, the creature attacks each combat and attacks a player other than that controller. Different players can goad the same creature. Record each source manually; do not treat goad as a copied keyword or automatic target restriction.",
        "aliases": [
            "goaded"
        ],
        "related": [],
        "tools": [],
        "revision": "CR 701.15",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-suspend",
        "title": "Suspend",
        "category": "Mechanics",
        "body": "A card may be exiled with time counters by its suspend action. Upkeep triggers remove counters; removal of the last counter can allow the card to be played without its mana cost. Playing it is optional under current rules and requires a legal play. Record actual time counters and reviewed outcomes separately; no automatic casting.",
        "aliases": [
            "suspended",
            "time counters"
        ],
        "related": [],
        "tools": [],
        "revision": "CR 702.62",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-cumulative-upkeep",
        "title": "Cumulative upkeep",
        "category": "Mechanics",
        "body": "The upkeep trigger adds an age counter, then offers a cost for every age counter on that permanent. Pay the complete applicable cost or sacrifice the permanent. Use the existing age counter and manual cost review rather than assuming a fixed cost or automatic sacrifice.",
        "aliases": [
            "age counters"
        ],
        "related": [],
        "tools": [],
        "revision": "CR 702.24",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-transform",
        "title": "Transform and convert",
        "category": "Mechanics",
        "body": "A qualifying double-faced permanent can turn to its other face without becoming a new object just because it transforms. Its displayed characteristics may change. Only supported double-faced objects can transform or convert; modal face choices when casting are a separate matter. When a creature stops being a creature, its marked damage remains until cleanup, and it leaves combat if attacking or blocking. Review the actual physical card and characteristics manually.",
        "aliases": [
            "double faced",
            "dfc",
            "convert",
            "mdfc"
        ],
        "related": [
            "rule-public-reentry-object"
        ],
        "tools": [],
        "revision": "CR 120.6, 506.4, 701.27, 701.28, 712",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-meld",
        "title": "Meld",
        "category": "Mechanics",
        "body": "Two matching physical meld cards can form one permanent represented by their combined faces. They are not simply two ordinary double-faced cards; their later zone changes need separate card records. Use manual review because the app’s ordinary public reentry model represents one card.",
        "aliases": [
            "melded",
            "meld pair"
        ],
        "related": [
            "rule-public-reentry-object"
        ],
        "tools": [],
        "revision": "CR 701.42, 713",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-adventure",
        "title": "Adventure",
        "category": "Mechanics",
        "body": "A resolving Adventure normally exiles its card rather than putting it into the graveyard. Its controller can subsequently play that card from exile under the granted permission, but not as the Adventure through that permission. Record the actual public-zone movement rather than assuming a countered spell grants permission.",
        "aliases": [
            "adventurer",
            "adventure spell"
        ],
        "related": [
            "rule-public-reentry-object"
        ],
        "tools": [],
        "revision": "CR 716",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-omen",
        "title": "Omen",
        "category": "Mechanics",
        "body": "An Omen is an alternative spell on one card. When it resolves, its controller shuffles that card into its owner’s library instead of putting it into the graveyard. It is not an Adventure and does not grant the same exile-based permission. Do not record hidden library order.",
        "aliases": [
            "omen spell"
        ],
        "related": [
            "rule-public-reentry-object"
        ],
        "tools": [],
        "revision": "CR 721",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-station",
        "title": "Station",
        "category": "Mechanics",
        "body": "The Station ability normally taps another untapped creature you control as its cost and adds charge counters based on that creature’s power on resolution. It uses sorcery timing. Station thresholds and any modifying effects must be reviewed from the actual card. Use the existing charge counter and recorded tap controls.",
        "aliases": [
            "stationed",
            "charge counters"
        ],
        "related": [],
        "tools": [
            "stats"
        ],
        "revision": "CR 702.184, 722",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-preparation",
        "title": "Preparation",
        "category": "Mechanics",
        "body": "A permanent with a prepare spell may become prepared, creating an alternative spell copy in exile. Its controller may cast that copy while the permission applies; casting it removes the prepared designation. Track the designation manually, not as a transferable counter or ordinary card face.",
        "aliases": [
            "prepared",
            "prepare spell"
        ],
        "related": [],
        "tools": [],
        "revision": "CR 723",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    },
    {
        "id": "mechanic-case",
        "title": "Cases",
        "category": "Mechanics",
        "body": "A Case checks its printed solve condition at the beginning of its controller’s end step. Once solved it keeps that designation until leaving the battlefield; its solved ability applies according to its type. Track actual solved state manually. Solved is neither a counter nor a copiable characteristic.",
        "aliases": [
            "case cards",
            "solved",
            "to solve"
        ],
        "related": [],
        "tools": [],
        "revision": "CR 720",
        "editorialStatus": "Reviewed educational summary",
        "source": "https://magic.wizards.com/en/rules",
        "reviewed": "2026-12-04",
        "version": 1
    }
]);
    // The eight approved Academy curriculum families, in suggested learning order.
    // Existing lesson and practice IDs are retained, so pathways do not reset progress.
    const paths = Object.freeze([
        {id:'getting-started',title:'1. Getting started',lessons:['start','opening-hand','damage'],practice:['lab-mulligan','lab-payment'],references:['reference-41','reference-60','reference-65']},
        {id:'understanding-cards',title:'2. Understanding cards',lessons:['types','card-type-line','ownership','public-zone-basics'],practice:['lab-multitype','lab-public-reentry-object'],references:['reference-25','reference-45','reference-46','rule-multiple-types','rule-public-hidden','rule-entry-loyalty-defense']},
        {id:'colors-and-mana',title:'3. Colors and mana',lessons:['mana','fixed-mana','learn-color-cost','learn-color-strategy'],practice:['lab-fixed-mana','lab-colorless-cost'],references:['reference-26','reference-47','reference-48','rule-colorless-cost','color-white-strategy','color-blue-strategy','color-black-strategy','color-red-strategy','color-green-strategy']},
        {id:'first-turn',title:'4. First match and turn',lessons:['turn','cast','cleanup'],practice:['lab-priority','lab-cleanup'],references:['reference-1','reference-2','reference-49']},
        {id:'combat',title:'5. Combat',lessons:['combat','creature-readiness','strike','combat-distribution','damage-modes','learn-siege-reentry'],practice:['lab-block','lab-ready','lab-block-distribution','lab-trample','lab-lifelink'],references:['reference-15','reference-20','reference-21','reference-59','rule-entry-loyalty-defense']},
        {id:'advanced-foundations',title:'6. Advanced foundations',lessons:['stack','target','triggers','replacement','state-checks','apnap-order','copy-review','duration-review'],practice:['lab-target','lab-ward','lab-zero-toughness','lab-target-partial','lab-copy-counters','lab-duration-cleanup'],references:['reference-3','reference-4','reference-5','reference-6','reference-7','reference-8','rule-continuous-layers']},
        {id:'deck-building',title:'7. Deck building',lessons:['deck','commander','format-check','learn-legacy-vintage','learn-oathbreaker'],practice:['lab-commander','lab-tax','lab-set-legality'],references:['reference-39','reference-64','reference-67','reference-68','strategy-role','format-legality']},
        {id:'advanced-strategy',title:'8. Advanced strategy',lessons:['planning-tempo','threat-review','departure','sticker-review','learn-team-departure','learn-team-priority-pass'],practice:['lab-depart-control','lab-shared-turn','lab-cleanup-exception'],references:['reference-37','reference-38','strategy-threat-review','strategy-resource-trade','rule-team-turns']}
    ].map(path=>Object.freeze({...path,lessons:Object.freeze(path.lessons),practice:Object.freeze(path.practice),references:Object.freeze(path.references)})));
    // Original field diagram, not a real printing, scan, card face, or legal card.
    const cardAnatomy = Object.freeze([
        ['Name','Teaching creature (illustrative only)'],
        ['Mana cost','2 + green: two generic and one green mana; mana value 3 in this example.'],
        ['Art / color','Illustration is not rules text. A color indicator or an effect can matter; art and frame color do not establish color.'],
        ['Type line','Legendary Artifact Creature, Construct. Legendary is a supertype; artifact and creature are types; Construct is a subtype.'],
        ['Text box','Rules text describes abilities. Reminder text explains rules; flavor text has no game effect. Use the current Oracle wording, which may differ from the printing.'],
        ['Power / toughness','2 / 3: power is used for combat damage; toughness matters for survival. Effects and counters may alter these values.'],
        ['Other card types','Planeswalker loyalty and battle defense numbers normally determine their starting counters. Not every card has power and toughness.'],
        ['Printing details','Set symbol or code, collector number, language and rarity identify print information. Older or unusual layouts may omit or relocate fields.']
    ].map(row=>Object.freeze(row)));
    window.ManaMeldLearningContent = Object.freeze({lessons,entries,scenarios,paths,cardAnatomy});
})();
