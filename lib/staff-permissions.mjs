// Roles are derived from protected database records, never request payloads.
export const accountRole=(profile,ownerId)=>!profile?'member':profile.id===ownerId?'admin':profile.moderator===true?'moderator':'member';
export const isStaff=role=>role==='admin'||role==='moderator';
export const roleName=role=>role==='admin'?'Administrator':role==='moderator'?'Moderator':'Member';
export function canManageMember(actorRole,targetRole,action){
 if(targetRole==='admin'||!isStaff(actorRole))return false;
 if(action==='role'||action==='reset'||action==='delete')return actorRole==='admin';
 if(action==='ban')return actorRole==='admin'||targetRole==='member';
 return false;
}
