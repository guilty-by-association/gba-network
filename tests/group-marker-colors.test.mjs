import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupMarkerColors,markerColor,DEFAULT_MARKER_COLOR} from '../lib/group-marker-colors.mjs';
test('group markers use group color only for eligible public incident areas',()=>{
 const p={id:'area',name:'Public park event',area_marker:true,latitude:38.1,longitude:-81.2};
 const pins=[p,{...p,id:'precise',area_marker:false},{...p,id:'unlinked'},{...p,id:'person'}];
 const folders=[{id:'org',kind:'organization',name:'Example Organization',marker_color:'#FF3300'},{id:'person',kind:'public-role',name:'Example Person',marker_color:'#00ff00'}];
 const links=['area','precise'].map(target_id=>({folder_id:'org',target_kind:'pin',target_id})).concat([{folder_id:'person',target_kind:'pin',target_id:'person'}]);
 assert.deepEqual([...groupMarkerColors(pins,folders,[],links,[])],[['area','#ff3300'],['precise',DEFAULT_MARKER_COLOR],['unlinked',DEFAULT_MARKER_COLOR],['person',DEFAULT_MARKER_COLOR]]);
});
test('network links color an eligible area and colors are sanitized',()=>{
 const p={id:'area',name:'Park event',area_marker:true,latitude:38.1,longitude:-81.2};
 const networks=[{id:'net',name:'Example',marker_color:'#abcdef'}];
 assert.equal(groupMarkerColors([p],[],networks,[],[{source_kind:'network',source_id:'net',target_kind:'pin',target_id:'area'}]).get('area'),'#abcdef');
 assert.equal(markerColor('\" onload=\"alert(1)'),DEFAULT_MARKER_COLOR);
});
