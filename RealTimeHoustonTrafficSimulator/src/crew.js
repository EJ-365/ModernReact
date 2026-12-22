import {people} from './people.js';
export function flightCrew(id,jet){
 function badge(i,role){
   const [name,f,skin,hair]=people[i];
   return `<span><svg viewBox="0 0 80 83" aria-hidden="true">
   <path fill="${hair}" d="M18 35Q14 6 40 7T62 35L65 ${f?68:41}H15Z"/>
   <path fill="${skin}" d="M32 47H48V66H32Z M23 27Q40 11 57 27V41Q40 73 23 41Z"/>
   <path fill="#dce6ef" d="M3 83Q4 64 29 60L40 70L51 60Q76 64 77 83Z"/>
   <path fill="#142134" d="M34 67H46L42 72L45 83H35L38 72Z M7 68L24 62L27 68L10 74Z M73 68L56 62L53 68L70 74Z"/>
   <path stroke="#33241f" stroke-width="2" d="M28 32l8 -1M44 31l8 1M29 36h6m10 0h6"/>
   <path fill="none" stroke="#793d31" d="M38 42h4m-7 5q5 3 10 0"/>
   <path fill="none" stroke="#87949f" stroke-width="3" d="M19 38C14 -2 66 -2 61 38M62 39Q62 50 45 50"/>
   <path stroke="#111923" stroke-width="8" d="M19 30v14M61 30v14"/>
   ${jet?'<path fill="#172435" d="M20 23L11 12Q40 -5 69 12L60 23Q40 32 20 23"/><path stroke="#e3be6d" stroke-width="2" d="M21 21H59M33 12L40 15L47 12"/>':''}
   </svg>${role}<br>${name}</span>`;
 }
 return '<div class="flightCrew">'+badge(id,jet?'Captain':'Pilot')+(jet?badge((id+3)%people.length,'First officer'):'')+'</div>';
}
