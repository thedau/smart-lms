export function buildRevision(env:NodeJS.ProcessEnv=process.env):string|null{
 const revision=env.APP_BUILD_REVISION||env.RENDER_GIT_COMMIT||'';
 return /^[a-f0-9]{7,64}$/i.test(revision)?revision.toLowerCase().slice(0,12):null;
}
