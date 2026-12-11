/* The Codes page: the wiki's "Active codes" table and its redeem steps, read live (the last
   list this phone got when there's no signal). Tap Copy, then type it into the keypad in
   front of your base. */
import { html } from 'ffb/ui';
import { useState, useEffect } from 'preact/hooks';

const WIKI = 'https://fortnite-creator-islands.fandom.com';
const PAGE = 'Fish for Brainrots - Codes';
const CODES_KEY = 'ffb-site-codes';

/** A wiki link, made absolute; anything else is dropped (text only). */
function wikiHref( href ) {
	return typeof href === 'string' && /^\/wiki\/[^"'<>]+$/.test( href ) ? WIKI + href : null;
}

/** The page's codes and steps: { codes: [{ code, reward: [{ text, href }], added }], steps } or null. */
function readCodes( text ) {
	const holder = document.createElement( 'template' );
	holder.innerHTML = text;
	const doc = holder.content;
	const heading = doc.querySelector( '#Active_codes' );
	let node = heading && heading.parentNode, table = null;
	while ( node && !table ) {
		node = node.nextElementSibling;
		if ( node && node.tagName === 'TABLE' ) {
			table = node;
		} else if ( node && node.querySelector && node.querySelector( 'table' ) ) {
			table = node.querySelector( 'table' );
		}
	}
	if ( !table ) {
		return null;
	}
	const rows = Array.prototype.slice.call( table.querySelectorAll( 'tr' ) ).slice( 1 );
	const codes = [];
	rows.forEach( ( tr ) => {
		const cells = tr.querySelectorAll( 'td' );
		if ( cells.length < 2 ) {
			return;
		}
		const code = cells[ 0 ].textContent.trim();
		if ( !/^[0-9A-Za-z-]{1,20}$/.test( code ) ) {
			return;
		}
		// the reward, keeping the wiki's links to the brainrot, rod or potion
		const reward = Array.prototype.map.call( cells[ 1 ].childNodes, ( n ) => ( {
			text: n.textContent,
			href: n.nodeType === 1 && n.tagName === 'A' ? wikiHref( n.getAttribute( 'href' ) ) : null
		} ) );
		const added = cells[ 2 ] ? cells[ 2 ].textContent.trim() : '';
		codes.push( { code, reward, added: added && added !== '—' ? added : '' } );
	} );
	// the redeem steps, also from the wiki page
	const how = doc.querySelector( '#How_to_redeem_a_code' );
	let steps = how && how.parentNode;
	while ( steps && steps.tagName !== 'OL' ) {
		steps = steps.nextElementSibling;
	}
	return {
		count: rows.length, codes,
		steps: steps ? Array.prototype.map.call( steps.querySelectorAll( 'li' ), ( li ) => li.textContent.trim() ) : []
	};
}

function useCodes() {
	const [ got, setGot ] = useState( null ); // { data, at } or { error }
	useEffect( () => {
		const show = ( text, at ) => {
			const data = readCodes( text );
			setGot( data ? { data, at } : { error: 'Couldn\'t read the codes. See the Codes page on the wiki.' } );
		};
		fetch( WIKI + '/api.php?action=parse&format=json&formatversion=2&origin=*&prop=text&disablelimitreport=1&page=' +
			encodeURIComponent( PAGE ) ).then( ( r ) => {
			if ( !r.ok ) {
				throw new Error( 'HTTP ' + r.status );
			}
			return r.json();
		} ).then( ( res ) => {
			try {
				localStorage.setItem( CODES_KEY, JSON.stringify( { at: Date.now(), html: res.parse.text } ) );
			} catch ( err ) {}
			show( res.parse.text, 0 );
		} ).catch( () => {
			let saved = null;
			try {
				saved = JSON.parse( localStorage.getItem( CODES_KEY ) || 'null' );
			} catch ( err ) {}
			if ( saved && typeof saved.html === 'string' ) {
				show( saved.html, saved.at );
			} else {
				setGot( { error: 'Couldn\'t reach the wiki for the codes. Check your connection and reload.' } );
			}
		} );
	}, [] );
	return got;
}

function CopyButton( { code } ) {
	const [ text, setText ] = useState( 'Copy' );
	const done = ( t ) => {
		setText( t );
		setTimeout( () => setText( 'Copy' ), 1800 );
	};
	return html`<button type="button" class="site-code-copy" aria-label=${ 'Copy code ' + code } onClick=${ () => {
		if ( navigator.clipboard && navigator.clipboard.writeText ) {
			navigator.clipboard.writeText( code ).then( () => done( 'Copied' ), () => done( code ) );
		} else {
			done( code );
		}
	} }>${ text }</button>`;
}

export function CodesPage( { on } ) {
	const got = useCodes();
	const data = got && got.data;
	return html`<section class="site-panel" id="panel-codes" role="tabpanel" aria-labelledby="tab-codes" hidden=${ !on }>
		<h2>Codes</h2>
		<p class="site-intro" id="codes-intro">${ data ?
		data.count + ' working codes, straight from the wiki\'s list. Tap Copy, then type it into the keypad in front of your base.' +
			( got.at ? ' (Offline: the list from ' + new Date( got.at ).toLocaleDateString( [], { month: 'short', day: 'numeric' } ) + '.)' : '' ) :
		'Every working code, straight from the wiki\'s list. Tap Copy, then type it into the keypad in front of your base.' }</p>
		<div class="site-codes" id="codes-list">${ !got ? html`<p class="site-status">Loading the codes from the wiki…</p>` :
		got.error ? html`<p class="site-status site-status-error">${ got.error }</p>` :
			data.codes.map( ( c ) => html`<div class="site-code" key=${ c.code }>
				<div class="site-code-top"><span class="site-code-value">${ c.code }</span><${ CopyButton } code=${ c.code } /></div>
				<div class="site-code-reward">${ c.reward.map( ( r ) => r.href ? html`<a href=${ r.href }>${ r.text }</a>` : r.text ) }</div>
				${ c.added && html`<div class="site-code-added">Added ${ c.added }</div>` }
			</div>` ) }</div>
		<h3 class="site-codes-how-title">How to redeem a code</h3>
		<div id="codes-how">${ data && data.steps.length > 0 && html`<ol class="site-codes-how">${ data.steps.map( ( s, i ) => html`<li key=${ i }>${ s }</li>` ) }</ol>` }</div>
		<p class="site-more">The full list, with expired codes: <a href="https://fortnite-creator-islands.fandom.com/wiki/Fish_for_Brainrots_-_Codes">Codes on the wiki</a>.</p>
	</section>`;
}
