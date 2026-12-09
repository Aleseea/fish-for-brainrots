/* The brainrot editor: brainrot, mutation, evolution, level and traits.
   Props:
     card       { name, mut, evo, level, traits: [names] }
     brainrots  Picker items for the brainrot list
     mutations  Picker items for the mutation list (best first); key = mutation index as text
     mutLead    function ( mutIndex ) -> { icon } or { color }
     stages     evolution stages [{ i, name, icon, mult }], 0 (none) to the highest
     traits     [{ name, mult, icon }] strongest first;  maxTraits
     maxLevel
     onChange   function ( patch )  e.g. { level: 150 } or { traits: [...] } */
import { html, render } from 'ffb/ui';
import { useState } from 'preact/hooks';
import { Picker } from 'ffb/picker';
import { LevelBox } from 'ffb/level';
import { EvoButton, EvoList } from 'ffb/evo';
import { TraitGrid } from 'ffb/traits';

export function BrainrotEditor( props ) {
	const { card, brainrots, mutations, mutLead, stages, traits, maxTraits, maxLevel, onChange } = props;
	const [ evoOpen, setEvoOpen ] = useState( false );
	const mutName = ( mutations.find( ( m ) => m.key === String( card.mut ) ) || {} ).name || '';
	return html`<div class="b-controls">
			<${ Picker } id="b-pick-br" label="Brainrot" placeholder="Choose a brainrot" chosen=${ card.name } lead=${ null } items=${ brainrots }
				onChoose=${ ( key ) => onChange( { name: key } ) } />
			<${ Picker } id="b-pick-mut" label="Mutation" placeholder="Type a mutation" chosen=${ mutName } lead=${ mutLead( card.mut ) } items=${ mutations }
				onChoose=${ ( key ) => onChange( { mut: Number( key ) } ) } />
			<${ EvoButton } value=${ card.evo } stages=${ stages } open=${ evoOpen } label="Evolution" onToggle=${ () => setEvoOpen( !evoOpen ) } />
			<${ LevelBox } id="b-lv-level" value=${ card.level } min=${ 1 } max=${ maxLevel } label=${ 'Level, 1 to ' + maxLevel }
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
