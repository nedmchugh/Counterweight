import type { ShotKind } from './classify';

/** What the siege master says about each kind of shot. None of these gives timing advice. */
export const REACTIONS: Readonly<Record<ShotKind, readonly string[]>> = {
  neverReleased: [
    'And the sling stays shut. A bold interpretation of the word "launch".',
    'You appear to have taken the stone for a ride and brought it home again.',
    'The stone would like to know if it did something wrong.',
    'A full lap of honour, and nobody let go. The crowd is baffled.',
    'We have invented the merry-go-round. The enemy is enchanted.',
    'Traditionally there is a second part. It involves letting go.',
    'I admire loyalty, but that stone must be allowed to leave us.',
    'The sling opened itself in the end, out of embarrassment.',
  ],
  groundRoll: [
    'A gentle roll across the grass. We are besieging them, not bowling.',
    'The stone has gone for a walk. Do wave.',
    'Somewhere a mole is drafting a complaint.',
    'It trundles! Like my uncle after supper.',
    'Flight is customary, but I respect a stone that knows its limits.',
    'The daisies fought bravely. The daisies lost.',
    'That was less a siege and more a delivery.',
    'The wall watched it go by with polite interest.',
  ],
  backward: [
    'The enemy is the other castle-shaped thing.',
    'Our own latrine has been neutralised. Well done, I suppose.',
    'Behind us! A daring attack on where we just were.',
    'The cook is unharmed. The soup is a casualty.',
    'You have breached the picnic. The picnic surrenders.',
    'Our supply wagon asks which side you are on.',
    'If they ever attack from the rear, we shall be ready.',
    'A splendid shot, viewed in a mirror.',
  ],
  straightUp: [
    'Magnificent height. I suggest we all take one large step to the left.',
    'You have declared war on the sky. The sky is considering its reply.',
    'Up it goes. Now we all get to feel very alive for a few seconds.',
    'A passing goose has filed a formal protest.',
    'Tall. Very tall. Not so much along.',
    'Hats on, everyone. Metal ones.',
    'The stone has seen things up there it cannot describe.',
    'Astronomy is a noble calling, but we were hired for the wall.',
  ],
  slammedDown: [
    'Straight into the turf. The worms have been warned.',
    'You have planted a stone. In spring we shall have pebbles.',
    'The ground started it, I am sure.',
    'A fine hole. If we dig four hundred more, we can tunnel in.',
    'That was not so much thrown as dropped with contempt.',
    'The meadow never saw it coming. The wall saw all of it.',
    'Gravity thanks you for your generous contribution.',
    'I have seen soufflés with more lift.',
  ],
  hitObstacle: [
    'The landscape takes another one for the enemy.',
    'You hit the scenery. It was, to be fair, enormous.',
    'That hill has been there a million years and you still surprised it.',
    'The rock has chosen a side, and it is not ours.',
    'Geology one, siegecraft nil.',
    'Over it, dear friend. The stone goes over it.',
    'A direct hit on something nobody was defending.',
    'The mountain will remember this. Mountains have little else to do.',
  ],
  farShort: [
    'Short. As in "a short trip", or "a short career in siegecraft".',
    'It landed in a different conversation entirely.',
    'Halfway there! Or thereabouts. Let us not measure.',
    'The defenders are squinting, trying to work out whom we are fighting.',
    'A stone in the middle of nowhere. Nowhere is most impressed.',
    'If we throw enough of those, we can walk across on them.',
    'The wall remains unhurt, and frankly a little lonely.',
    'You have liberated a patch of grass. Hold it at all costs.',
  ],
  nearShort: [
    'So close the castle flinched.',
    'It stopped at the doorstep, like a shy guest.',
    'I could hear their knees knocking. Or possibly mine.',
    'A whisker short. A long, thick whisker, but a whisker.',
    'They felt the breeze. Next time they shall feel the rest.',
    'The stone got near enough to read the welcome mat.',
    "Nearly! The cruellest word in the siege master's book.",
    'The gatekeeper has just swallowed his whistle.',
  ],
  farLong: [
    'Over the wall, over the hill and out of our jurisdiction.',
    'Somewhere beyond, a farmer has gained a stone and lost a turnip.',
    'It is still going. Send it a postcard.',
    'The next castle along sends its regards, and an invoice.',
    'Tremendous range. The wrong range, but tremendous.',
    'You have besieged tomorrow.',
    'The defenders all looked up, then back, then rather smug.',
    'Birds will use that as a landmark on the way south.',
  ],
  nearLong: [
    'Just over! The sentries have new hairstyles.',
    'It cleared the wall by the width of a nervous archer.',
    "You have hit the castle's back garden. The marrows are inconsolable.",
    'Past the last tower and into the washing line.',
    'So near that the flag saluted as it went by.',
    'A lovely view of the battlements, the stone reports.',
    'Overshot, like my third marriage proposal.',
    'They ducked! One does not duck for amateurs.',
  ],
  glancingHit: [
    'A tap. The castle has turned to see who is there.',
    'You have scuffed it. They will have to repaint.',
    'Contact! Mild, courteous contact.',
    'The wall felt that the way I feel a light drizzle.',
    'A nick in the stonework. History begins with nicks.',
    'That loosened some moss, and one or two opinions.',
    'A knock at the door. Now for the rest of the conversation.',
    'It counts. I have built a career on things that merely count.',
  ],
  solidHit: [
    'There! That is the sound of masonry reconsidering.',
    'A proper wallop. My old mother would have wept, and she built walls.',
    'Oh, that went in like a spoon into custard.',
    'The architect has just sat down, very suddenly.',
    'Stone meets stone, and ours was in the greater hurry.',
    'Lovely. Do it again before they find the mortar.',
    "Somebody's bedroom is now somebody's balcony.",
    'That is going to let in a terrible draught.',
  ],
  devastatingHit: [
    'Great heavens. I felt that in my fillings.',
    'That was not a hit, that was an eviction.',
    'Half the wall has resigned, effective at once.',
    'I shall describe that one at dinners until people stop inviting me.',
    'The castle is now largely a rumour.',
    'Like a cathedral falling down a flight of stairs. Exquisite.',
    'Somewhere a mason has dropped his sandwich and does not know why.',
    'Hang that shot in a gallery. Though not in that building.',
  ],
};

/** Correct for an early release only: it launches too steeply. */
export const EARLY: readonly string[] = [
  'You let go early. Hold on a hair longer.',
  'That was early. Let the sling come further round before you open it.',
  'Too soon! Give it another heartbeat.',
  'Early, I fear. A later release flies flatter.',
  'Patience. Open the sling a touch later.',
  'You rushed it. Wait until the stone has climbed a little further.',
  'Early. The machine had more to give, so let it.',
  'Let go later next time. Breathe in, and then a bit more in.',
];

/** Correct for a late release only: it launches too flat. */
export const LATE: readonly string[] = [
  'You let go late. Release a hair sooner.',
  'That was late. Open the sling before the stone comes so far over.',
  'Too long! Let go a heartbeat sooner.',
  'Late, I fear. An earlier release flies steeper.',
  'You clung to it. Open the sling a touch earlier.',
  'A shade late. The stone was already on its way down in spirit.',
  'Late. Trust your hand, and let go sooner.',
  'Sooner next time. The stone is eager, so indulge it.',
];

/** For three misses in a row. `{time}` becomes how far out the release was. */
export const KIND_EARLY: readonly string[] = [
  'Come, sit by me a moment. You are only {time} early. Same swing, and hold on that much longer.',
  'No jokes this time. Wait {time} longer than you just did, and it will land.',
  'You are nearer than you think. Count the creak as it rises, then let go {time} later.',
  'Every master missed three in a row once. I missed nine. Hold on {time} longer.',
];
export const KIND_LATE: readonly string[] = [
  'Come, sit by me a moment. You are only {time} late. Same swing, and let go that much sooner.',
  'No jokes this time. Let go {time} sooner than you just did, and it will land.',
  'You are nearer than you think. Listen to the creak as it rises, then let go {time} earlier.',
  'Every master missed three in a row once. I missed nine. Release {time} sooner.',
];
export const KIND_SILENT: readonly string[] = [
  'It is two presses, my friend. One to drop the weight, and one to open the sling as the stone climbs.',
  'Let us go slowly. Press once, watch the stone rise on the left, and press again before it reaches the top.',
  'The second press is the whole art. Any second press will do for now. We shall refine it later.',
  'Try this: the moment the stone passes the arm on its way up, press again.',
];

/** For a loadout that no timing could bring to the wall. */
export const CANNOT_REACH: readonly string[] = [
  'And in truth, no timing would have saved it. That stone cannot reach from here. Pick another.',
  'Do not blame your thumb. This stone will not go that far. Choose a different one.',
  'The fault is in the choosing. This machine cannot put that stone on that wall.',
  'You could try all day. That stone does not reach. Another might.',
];

export const REPEAT: readonly string[] = [
  'The very same again! Consistency is a virtue, though not this one.',
  'I believe we have seen this performance. I did not call for an encore.',
  'Twice! At this point it is a style.',
  'Once is a mistake. Twice is a tradition. Let us not found a religion.',
  'If the plan was to bore them into surrender, it is going well.',
  'I have a feeling of having been here before. So has the grass.',
  'Identical! You could set a clock by it. A wrong clock.',
  'The definition of optimism, demonstrated live.',
];

export const LAST_SHOT: readonly string[] = [
  'One stone left. No pressure. Well, some pressure.',
  'This is the last one. I shall be watching through my fingers.',
  'One more in the cart. Make it a story worth telling.',
  'Our final stone. I have named it Gerald. Do right by Gerald.',
  'Last stone. Legends are made of these, and so are cautionary tales.',
  'One left. Breathe. Then do the other thing.',
  'The cart is nearly empty, and so is my flask. One more.',
  'A single stone remains, and I believe in it. And in you, a little.',
];

export const WON: readonly string[] = [
  'The wall is down! I always said so. I said it very quietly, but I said it.',
  'Breached! Somebody fetch the good cheese.',
  'And that, my friend, is how a castle becomes a view.',
  'They are waving a white tablecloth. We have won, and possibly lunch.',
  'Victory! My knees are weeping, which is how they show joy.',
  'Splendid work. I would not have missed it, and more to the point nor did you.',
  'The gate is open, in the sense that there is no longer a gate.',
  'A triumph. I shall tell everyone it was my idea, and that you were marvellous.',
];

export const FIRST_TRY: readonly string[] = [
  'At the first attempt! I had a whole consoling speech prepared. Wasted.',
  'First try. I have trained dukes who took a fortnight.',
  'In one siege! Have you done this before? Should I be worried?',
  'The first attempt, and down it comes. I need to sit down, and so do they.',
  'Straight through at the first asking. The bards will have to shorten the song.',
  'First time! I have never been so proud and so slightly redundant.',
  'No rehearsal at all. You are either gifted or a neighbour with a grudge.',
  'One attempt. I had budgeted for weeks. There is so much soup.',
];

export const LOST: readonly string[] = [
  'Out of stones. But you have loosened their nerve, and nerve does not come with mortar. Again!',
  'They still have a wall. We still have an afternoon. Load up.',
  'A setback. I collect them. The next siege is always the good one.',
  'The wall stands, but it is standing nervously. Once more.',
  'Every great siege has a first draft. That was a promising first draft.',
  'We retire with honour and a much better idea of the range. Again?',
  'Chin up. You learned more in that than I did in my first three campaigns.',
  'Not today, says the wall. Not yet, say I. Fetch more stones.',
];

/** By level number. Each hides a real hint about the ground, the wind or the choice of stone. */
export const INTROS: Readonly<Record<number, readonly string[]>> = {
  1: [
    'A flat meadow, a still morning, and a wall that has done nothing to deserve this. Watch the golden glow, and open the sling as the stone passes through it.',
    'Your first siege! Press once to drop the weight, and again to let go. The stone should still be climbing when you do. So, ideally, should your spirits.',
    'No wind, no hills, no excuses. The middling stone suits this meadow, much as I suit a comfortable chair. Let go just before the top of the swing.',
  ],
  2: [
    'Rolling hills, like a rumpled blanket with a castle in it. The small machine strains to reach, so consider its larger cousin and a hundredweight or two of stone.',
    'The castle sits a little above us, and is smug about it. A medium machine with the hundred kilogram stone gives you the most forgiving timing.',
    'Hills! Good for sheep and bad for the knees. Do not skim them. A high, handsome arc clears the lot.',
  ],
  3: [
    'A river valley. Charming, damp, and downhill all the way, so your stone will travel farther than you expect. Much like my last apprentice.',
    'They are fifteen meters below us, which is the polite direction for throwing things. Anything short goes in the river, and the trout are blameless.',
    'Mind the river. A stone that lands there does not skip, it merely leaves. The heavy stone and the medium machine will see you across.',
  ],
  4: [
    'A keep on a hilltop, thirty-five meters up. Built by a man who hated visitors. The fifty kilogram stone just reaches, at its very best angle.',
    'Uphill. It is always uphill. You will want nearly all the range the machine has, so let go near the middle of its powers and not at either end.',
    'High ground! They can see us, we can see them, and it is all rather awkward. Aim for a full, round arc. Flat shots will only bully the hillside.',
  ],
  5: [
    'The coast. Bracing, they call it, when your hat is in France. The wind blows in our faces, and light stones feel it most.',
    'A headwind, straight off the sea. It will shave meters from every shot, so bring a stone with some weight to its opinions.',
    'Salt air, gulls, and a citadel with a view. The wind steals range from a high lob. Fifty kilograms will argue back.',
  ],
  6: [
    'There is a ridge in the way. A large one, with trees on it, looking pleased with itself. Over the top, if you please. Low shots are firewood.',
    'You cannot see the castle for the hill, so consult the little map. Both machines can clear the ridge, and each wants its own stone.',
    'A forest ridge fifty-five meters high. The squirrels are neutral. Throw steeply enough to clear it, and heavily enough to matter.',
  ],
  7: [
    'A mesa. Sixty meters of rock with a castle on it, like a cake nobody can reach. We have a wind at our backs and a very large machine.',
    'The desert wind is with us for once. The big machine and the biggest stone have the kindest timing. Your budget may feel otherwise.',
    'There is a canyon, which is for falling into, and a mesa, which is for hitting. Try not to confuse the two. Full power, and a full arc.',
  ],
  8: [
    'A swamp. My boots have drowned. The wind is foul in both senses and blows straight at us, so favour the heavier stones.',
    'Mist, mud, and something that croaks my name. The medium machine with fifty kilograms is the forgiving choice, and the thrifty one.',
    'Everything short of the wall is bog. The headwind is stronger than on the coast, so give the stone its best angle and no less.',
  ],
  9: [
    'A mountain pass, with rather more mountain than pass. The peak is ninety meters. Your stone must be higher. I shall wait here.',
    "Beyond that peak, half a kilometer off, there is a castle. You will have to take my word for it, and the map's. The large machine, and a hundred kilograms.",
    'Snow, wind and altitude. The arc has to clear the summit and still have the legs to land. Only the very best release will do.',
  ],
  10: [
    'A volcano. Somebody built a castle on a volcano, and we are the ones with a reputation for poor judgement. A crag, a headwind, and ninety meters up. Farewell, eyebrows.',
    'The last castle. A crag in front, fire underneath, and a gale in our teeth. The hundred kilogram stone, the full arc, and all the nerve you have.',
    'Everything I taught you, all at once, and warmer. Clear the crag, mind the wind, and let go at the very heart of the swing.',
  ],
};

/** For sieges made up on the spot. */
export const ENDLESS_INTROS: readonly string[] = [
  'Another castle! They grow them somewhere, I am sure of it. Look at the map, and mind the wind.',
  'I do not know this place, and it does not know us. Let us fix the second part.',
  'Fresh ground and fresh walls, and the same old stones. Study the little map before you choose.',
  'No songs were ever written about this castle. Let us make sure none ever are.',
  'The scouts drew this one in a hurry. Check the wind, choose your stone and trust your ear.',
  'One more siege. There is always one more siege. I find it rather comforting.',
];
