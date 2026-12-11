/* The brainrot editor: brainrot, mutation, evolution, level and traits. The Value beta's
   card and My Brainrots' form both use it.
   Props:
     card       { name, evo, level, traits: [names] }
     mutKey     the chosen mutation's key in `mutations`
     brainrots  Picker items for the brainrot list
     mutations  Picker items for the mutation list (best first), each with icon or color
     stages     evolution stages [{ i, name, icon, mult }], 0 (none) to the highest
     traits     [{ name, mult, icon }] strongest first;  maxTraits
     maxLevel
     idp        a prefix for the fields' ids (two editors can be on one page)
     onChange   function ( patch )  e.g. { level: 150 }, { traits: [...] }, { mut: key } */
import { html, render } from 'ffb/ui';
import { useState } from 'preact/hooks';
import { Picker } from 'ffb/picker';
import { LevelBox } from 'ffb/level';
import { EvoButton, EvoList } from 'ffb/evo';
import { TraitGrid } from 'ffb/traits';

export function BrainrotEditor( props ) {
	const { card, mutKey, brainrots, mutations, stages, traits, maxTraits, maxLevel, onChange } = props;
	const idp = props.idp || 'b';
	const [ evoOpen, setEvoOpen ] = useState( false );
	const m = mutations.find( ( x ) => x.key === mutKey );
	const lead = m ? ( m.icon ? { icon: m.icon } : { color: m.color } ) : null;
	return html`<div class="b-controls">
			<${ Picker } id=${ idp + '-pick-br' } label="Brainrot" placeholder="Choose a brainrot" chosen=${ card.name } lead=${ null } items=${ brainrots }
				onChoose=${ ( key ) => onChange( { name: key } ) } />
			<${ Picker } id=${ idp + '-pick-mut' } label="Mutation" placeholder="Type a mutation" chosen=${ m ? m.name : '' } lead=${ lead } items=${ mutations } limit=${ 0 }
				onChoose=${ ( key ) => onChange( { mut: key } ) } />
			<${ EvoButton } value=${ card.evo } stages=${ stages } open=${ evoOpen } label="Evolution" onToggle=${ () => setEvoOpen( !evoOpen ) } />
			<${ LevelBox } id=${ idp + '-lv-level' } value=${ card.level } min=${ 1 } max=${ maxLevel } label=${ 'Level, 1 to ' + maxLevel }
				onChange=${ ( n ) => onChange( { level: n } ) } />
			${ evoOpen && html`<${ EvoList } value=${ card.evo } stages=${ stages } onChoose=${ ( i ) => {
				setEvoOpen( false );
				onChange( { evo: i } );
			} } />` }
		</div>
		<${ TraitGrid } traits=${ traits } picked=${ card.traits } max=${ maxTraits }
			onToggle=${ ( name ) => {
				const on = card.traits.indexOf( name ) >= 0;
				onChange( { traits: on ? card.traits.filter( ( n ) => n !== name ) : card.traits.concat( [ name ] ).slice( 0, maxTraits ) } );
			} } />`;
}

// for plain (non-module) pages like beta.js: draw it into a node, updating in place
export function mountBrainrotEditor( node, props ) {
	render( html`<${ BrainrotEditor } ...${ props } />`, node );
}
