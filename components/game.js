/* The game's figures for the Preact pages: income, money text, the editor's lists,
   and the player's saved profile (rebirth, indexes, VIP...). Same maths as
   Module:Brainrot / beta.js / calc.js; D is the wiki's catalog (.ffb-trade-data). */

export const UNITS = [ [ '', 'none', 1 ], [ 'K', 'thousand', 1e3 ], [ 'M', 'million', 1e6 ], [ 'B', 'billion', 1e9 ], [ 'T', 'trillion', 1e12 ],
	[ 'Qa', 'quadrillion', 1e15 ], [ 'Qi', 'quintillion', 1e18 ], [ 'Sx', 'sextillion', 1e21 ], [ 'Sp', 'septillion', 1e24 ],
	[ 'Oc', 'octillion', 1e27 ], [ 'No', 'nonillion', 1e30 ], [ 'Dc', 'decillion', 1e33 ], [ 'Ud', 'undecillion', 1e36 ],
	[ 'Dd', 'duodecillion', 1e39 ], [ 'Td', 'tredecillion', 1e42 ], [ 'Qad', 'quattuordecillion', 1e45 ] ];
const SUFFIXES = UNITS.slice( 1 ).reverse().map( ( u ) => [ u[ 2 ], u[ 0 ] ] );
const BLENDS = {
	rainbow: 'linear-gradient(135deg, #ef4444, #f59e0b, #eab308, #22c55e, #3b82f6, #a855f7)',
	'fire-ice': 'linear-gradient(135deg, #ef4444 50%, #60a5fa 50%)',
	party: 'linear-gradient(135deg, #ec4899, #f59e0b, #22c55e, #3b82f6)',
	// navy with blue, pink and purple squares (user, 2026-12-19)
	glitch: 'linear-gradient(#3b82f6, #3b82f6) 18% 18% / 36% 36% no-repeat, linear-gradient(#ec4899, #ec4899) 88% 45% / 36% 36% no-repeat, linear-gradient(#a855f7, #a855f7) 30% 92% / 36% 36% no-repeat, #1b2350'
};

export function fmt( v ) {
	if ( !isFinite( v ) ) {
		return '—';
	}
	for ( const [ n, s ] of SUFFIXES ) {
		if ( v >= n ) {
			return '$' + String( Math.floor( v / n * 10 ) / 10 ).replace( /\.0$/, '' ) + s;
		}
	}
	return '$' + Math.round( v );
}

export function icon( path, w ) {
	return path && window.ffbIconUrl ? ( window.ffbIconUrl( path, w || 40 ) || '' ) : '';
}

export function paint( c ) {
	return c && BLENDS[ c ] ? BLENDS[ c ] : ( c || '#8a8a90' );
}

// a brainrot's picture from the sprite sheet (a style object), or null
export function spriteStyle( name ) {
	const S = window.FFB_SPRITE, k = S && S.index[ name ];
	if ( k == null ) {
		return null;
	}
	return { backgroundRepeat: 'no-repeat', backgroundSize: ( S.cols * 100 ) + '% ' + ( S.rows * 100 ) + '%',
		backgroundPosition: ( k % S.cols ) / ( S.cols - 1 ) * 100 + '% ' + Math.floor( k / S.cols ) / ( S.rows - 1 ) * 100 + '%' };
}

/* Everything worked out from one catalog, once. Rows here are
   { name, mutation (its name), traits: [names], evo, level }. */
const games = new WeakMap();
export function game( D ) {
	let g = games.get( D );
	if ( g ) {
		return g;
	}
	const BR = {}, MUT = {}, TM = {};
	D.brainrots.forEach( ( b ) => {
		BR[ b[ 0 ] ] = b;
	} );
	D.mutations.forEach( ( m, i ) => {
		MUT[ m[ 0 ] ] = { i, mult: m[ 1 ] };
	} );
	D.traits.forEach( ( t ) => {
		TM[ t[ 0 ] ] = t[ 1 ];
	} );
	const defaultMut = D.mutations[ 0 ][ 0 ];
	const growth = ( L ) => {
		const from = D.highGrowthFrom || D.maxLevel + 1;
		return L < from ? Math.pow( D.growth, L - 1 ) : Math.pow( D.growth, from - 2 ) * Math.pow( D.highGrowth, L - from + 1 );
	};
	const evoF = ( e ) => ( e ? D.evolutions[ e ] : 1 );
	const base = ( r ) => ( r.name && BR[ r.name ] && BR[ r.name ][ 2 ] != null ? BR[ r.name ][ 2 ] : 0 );
	const total = ( r ) => {
		let s = r.mutation && r.mutation !== defaultMut && MUT[ r.mutation ] ? MUT[ r.mutation ].mult : 0;
		r.traits.forEach( ( n ) => {
			s += TM[ n ] || 0;
		} );
		return s || 1;
	};
	const known = ( r ) => !!( r.name && BR[ r.name ] && BR[ r.name ][ 2 ] != null );
	const stages = [];
	for ( let e = 0; e <= D.maxEvolution; e++ ) {
		stages.push( { i: e, name: e ? 'Evo ' + e : 'Not evolved', icon: e ? icon( D.evolutionIcons[ e - 1 ] ) : '', mult: Math.round( evoF( e ) * 100 ) / 100 } );
	}
	// what the +1 upgrade bought AT level L costs, per unit of strength (Module:Brainrot p._price)
	const priceCurve = ( L ) => {
		const from = D.newCostFrom || D.maxLevel + 1, late = D.lateCostFrom || D.maxLevel + 1, mid = D.midCostFrom || from, c = D.costGrowth;
		if ( L < mid ) {
			return Math.pow( c, L - 1 );
		}
		if ( L < from ) {
			return Math.pow( c, mid - 2 ) * Math.pow( D.midCostGrowth, L - mid + 1 );
		}
		if ( L < late ) {
			return D.newCostStart * Math.pow( D.newCostGrowth, L - from );
		}
		return D.newCostStart * Math.pow( D.newCostGrowth, late - 1 - from ) * D.lateCostStep * Math.pow( D.lateCostGrowth, L - late );
	};
	// what an evolution multiplies upgrade prices by
	const evoPrice = ( e ) => {
		if ( !e ) {
			return 1;
		}
		const p = D.evoPrices && D.evoPrices[ e ];
		return typeof p === 'number' ? p : Math.sqrt( D.evolutions[ e ] );
	};
	// the cost of levels from..to-1 at evolution `stage`, for strength = base x total
	const climb = ( strength, stage, from, to ) => {
		let t = 0;
		for ( let L = from; L < to; L++ ) {
			t += priceCurve( L );
		}
		return strength * evoPrice( stage ) * t;
	};
	const traitsBest = D.traits.slice().sort( ( a, b ) => b[ 1 ] - a[ 1 ] );
	g = {
		D, BR, MUT, TM, defaultMut, growth, evoF, base, total, known, stages, priceCurve, evoPrice, climb,
		inc: ( r ) => base( r ) * total( r ) * evoF( r.evo ) * growth( r.level ),
		maxed: ( r ) => base( r ) * total( r ) * evoF( D.maxEvolution ) * growth( D.maxLevel ),
		lv1: ( r ) => base( r ) * total( r ),
		sell: ( r ) => base( r ) * total( r ) * evoF( r.evo ) * growth( r.level ) * ( D.valueMult || 20 ),
		rarity: ( name ) => ( BR[ name ] ? BR[ name ][ 1 ] : '' ),
		rarityColor: ( name ) => ( BR[ name ] ? D.rarityColors[ BR[ name ][ 1 ] ] || '#38383d' : '#38383d' ),
		mutColor: ( m ) => paint( D.mutationColors[ m ] || '#8a8a90' ),
		// a square's mutation badge: its icon, with its colour for when there's no icon (or it won't load)
		mutBadge: ( m ) => ( m && m !== defaultMut && MUT[ m ] ? { src: icon( D.mutationIcons[ m ] ), color: paint( D.mutationColors[ m ] || '#8a8a90' ), name: m } : null ),
		traitIcon: ( n ) => icon( D.traitIcons[ n ] ),
		byBest: ( names ) => names.slice().sort( ( a, b ) => ( TM[ b ] || 0 ) - ( TM[ a ] || 0 ) ),
		traitsBest: traitsBest.map( ( t ) => ( { name: t[ 0 ], mult: t[ 1 ], icon: icon( D.traitIcons[ t[ 0 ] ] ) } ) ),
		// the Picker lists (components/picker.js)
		brainrotItems: D.brainrots.filter( ( b ) => b[ 2 ] != null ).sort( ( x, y ) => y[ 2 ] - x[ 2 ] || ( x[ 0 ] < y[ 0 ] ? -1 : 1 ) ).map( ( r ) => ( {
			key: r[ 0 ], name: r[ 0 ], meta: r[ 1 ], metaColor: D.rarityColors[ r[ 1 ] ] || 'var(--b-muted)', right: fmt( r[ 2 ] ) + '/s',
			hay: ( r[ 0 ] + ' ' + r[ 1 ] ).toLowerCase(), pic: spriteStyle( r[ 0 ] )
		} ) ),
		mutationItems: D.mutations.map( ( m, i ) => ( {
			key: m[ 0 ], name: m[ 0 ], mult: m[ 1 ], right: i ? '×' + m[ 1 ] : '', icon: i ? icon( D.mutationIcons[ m[ 0 ] ] ) : '',
			color: paint( D.mutationColors[ m[ 0 ] ] || '#8a8a90' ), hay: m[ 0 ].toLowerCase()
		} ) ).sort( ( x, y ) => y.mult - x.mult || ( x.name < y.name ? -1 : 1 ) ),
		// rarities from the commonest up (the order the wiki lists their colours in)
		rarityOrder: Object.keys( D.rarityColors || {} )
	};
	games.set( D, g );
	return g;
}

/* ---- the player's profile (My stats), as calc.js saves it ('ffb-profile') ---- */
const SLOTS_START = 8, SLOT_REBIRTHS = [ 5, 8, 12, 15, 19, 23, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35 ];
export const PROFILE_KEY = 'ffb-profile';
export function readProfile() {
	let p = null;
	try {
		p = JSON.parse( localStorage.getItem( PROFILE_KEY ) || 'null' );
	} catch ( e ) {}
	const saved = !!p;
	p = p && typeof p === 'object' ? p : {};
	const whole = ( x, lo, hi ) => typeof x === 'number' && x === Math.floor( x ) && x >= lo && x <= hi;
	const rebirth = whole( p.rebirth, 0, 55 ) ? p.rebirth : 0;
	const indexes = Array.isArray( p.indexes ) ? p.indexes.filter( ( m ) => typeof m === 'string' ).length : 0;
	const friends = whole( p.friends, 0, 3 ) ? p.friends : 0;
	const vip = p.vip === true;
	const fromRebirth = rebirth <= 35 ? 1 + 0.5 * rebirth : 18.5 + 0.25 * ( Math.min( rebirth, 54 ) - 35 ) + ( rebirth >= 55 ? 0.5 : 0 );
	return {
		saved, rebirth, vip, hours: typeof p.hours === 'number' ? p.hours : 1,
		slots: SLOTS_START + SLOT_REBIRTHS.filter( ( r ) => r <= rebirth ).length,
		mult: ( fromRebirth + 0.5 * indexes + 0.5 * friends ) * ( vip ? 2 : 1 )
	};
}
/* ---- the Spinny Wheel's cash prizes: minutes of your income, never less than a floor ----
   One wheel per rebirth stage (the highest one reached). Minutes from the developers'
   October 2, 2026 rebalance (wheels 1-6 20/40, wheel 7 30/60, wheel 8 40/60), floors from
   their Spin Wheel sheet (September 27); the wiki's Wheel Spin page has the rest. */
export const WHEELS = [
	{ name: 'Stone', rebirth: 0, cash: [ [ 20, 5e5 ], [ 40, 1e6 ] ] },
	{ name: 'Gold', rebirth: 3, cash: [ [ 20, 5e6 ], [ 40, 1e7 ] ] },
	{ name: 'Ice', rebirth: 8, cash: [ [ 20, 5e6 ], [ 40, 1e7 ] ] },
	{ name: 'Emerald', rebirth: 14, cash: [ [ 20, 1e8 ], [ 40, 1e9 ] ] },
	{ name: 'Ruby', rebirth: 21, cash: [ [ 20, 1e8 ], [ 40, 1e9 ] ] },
	{ name: 'Galaxy', rebirth: 28, cash: [ [ 20, 1e8 ], [ 40, 1e9 ] ] },
	{ name: 'Amethyst', rebirth: 36, cash: [ [ 30, 5e35 ], [ 60, 1e36 ] ] },
	{ name: 'Rainbow', rebirth: 45, cash: [ [ 40, 5e35 ], [ 60, 1e36 ] ] }
];
export function wheelFor( rebirth ) {
	return WHEELS.filter( ( w ) => w.rebirth <= rebirth ).pop();
}
// [{ min, amount }] small then large, for an income per second
export function wheelCash( wheel, perSec ) {
	return wheel.cash.map( ( c ) => ( { min: c[ 0 ], amount: Math.max( c[ 1 ], perSec * 60 * c[ 0 ] ) } ) );
}

// keeps everything else in the saved profile as it is
export function saveProfileHours( hours ) {
	try {
		const p = JSON.parse( localStorage.getItem( PROFILE_KEY ) || '{}' ) || {};
		p.hours = hours;
		localStorage.setItem( PROFILE_KEY, JSON.stringify( p ) );
	} catch ( e ) {}
}

/* ---- the saved list ('ffb-collection', calc.js's format, version 1) ----
   { v: 1, r: [ [ name, mutation, [traits], evolution, level, 1 if in the base ] ] } */
export const COLLECTION_KEY = 'ffb-collection';
export function readCollection( D ) {
	let text = null;
	try {
		text = localStorage.getItem( COLLECTION_KEY );
	} catch ( e ) {}
	const out = { rows: [], blocked: false };
	if ( !text ) {
		return out;
	}
	let parsed;
	try {
		parsed = JSON.parse( text );
	} catch ( e ) {
		out.blocked = true; // unreadable: leave it for the classic page to report
		return out;
	}
	const list = Array.isArray( parsed ) ? parsed : parsed && parsed.v === 1 && Array.isArray( parsed.r ) ? parsed.r : null;
	if ( !list ) {
		out.blocked = true; // a newer format: don't overwrite it
		return out;
	}
	const whole = ( x, lo, hi ) => typeof x === 'number' && x === Math.floor( x ) && x >= lo && x <= hi;
	list.forEach( ( it ) => {
		if ( !Array.isArray( it ) || typeof it[ 0 ] !== 'string' || !it[ 0 ].trim() ) {
			return;
		}
		out.rows.push( {
			name: it[ 0 ].trim(),
			mutation: typeof it[ 1 ] === 'string' && it[ 1 ] ? it[ 1 ] : D.mutations[ 0 ][ 0 ],
			traits: ( Array.isArray( it[ 2 ] ) ? it[ 2 ] : [] ).filter( ( t, i, a ) => typeof t === 'string' && t && a.indexOf( t ) === i ).slice( 0, D.maxTraits || 3 ),
			evo: whole( it[ 3 ], 0, D.maxEvolution ) ? it[ 3 ] : 0,
			level: whole( it[ 4 ], 1, D.maxLevel ) ? it[ 4 ] : 1,
			inBase: it[ 5 ] === 1 || it[ 5 ] === true
		} );
	} );
	return out;
}
export function writeCollection( rows ) {
	const text = JSON.stringify( { v: 1, r: rows.filter( ( r ) => r.name ).map( ( r ) => [ r.name, r.mutation, r.traits.slice(), r.evo, r.level ].concat( r.inBase ? [ 1 ] : [] ) ) } );
	try {
		localStorage.setItem( COLLECTION_KEY, text );
	} catch ( e ) {
		return false;
	}
	// the classic page (calc.js) reloads its list when this fires
	window.dispatchEvent( new Event( 'ffb-collection-changed' ) );
	return true;
}
