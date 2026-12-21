// In-memory cases, never permission grants or real clinical decisions.
export function advance(flow,history,actor,choice){
 const step=flow.steps[history.length]
 if(!step||!step.roles.includes(actor))throw Error('An authorised team member must perform this step.')
 if(step.distinct&&history.at(-1)?.actor===actor)throw Error('A different member of staff must check independently.')
 if(!Object.hasOwn(step.options,choice))throw Error('Choose a listed action.')
 const stop=step.options[choice]
 if(stop)throw Error(stop)
 return [...history,{actor,action:step.title,choice}]
}
