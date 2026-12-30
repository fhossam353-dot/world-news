// الشغل التقيل بيتقسم حتت، وبين كل حتة والتانية الشاشة بترد على صباع المستخدم
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
export const breathe = () => sleep(0);
export const idle = () => new Promise((done) => (window.requestIdleCallback ? requestIdleCallback(done, { timeout: 1500 }) : setTimeout(done, 60)));

/** الخطوات ورا بعض، كل خطوة لما الموبايل يفضى. خطوة تقع متوقفش اللي بعدها. */
export async function whenIdle(...steps) {
  for (const step of steps) {
    await idle();
    try {
      step();
    } catch (e) {
      console.warn("idle:", e.message);
    }
  }
}
