import type { TrainFrame } from "../game";
import type { Messages } from "./i18n";

const CSS = `
.fuji-ride{position:fixed;inset:0;z-index:25;overflow:hidden;font:15px system-ui,sans-serif;color:#f4eee2}
.fuji-ride[hidden],.fuji-ride [hidden]{display:none}
.fuji-riding .hud,.fuji-riding .map,.fuji-riding .debug-box{visibility:hidden}
/* The wall has a cutout behind the frame so the live 3D scenery stays visible through the glass. */
.fuji-carriage{
  --top:8dvh;--side:7vw;--bottom:18dvh;--frame:clamp(13px,1.55vw,23px);
  --wall-x:calc(var(--side) + 10px);--wall-top:calc(var(--top) + 10px);--wall-bottom:calc(100% - var(--bottom) - 10px);
  position:absolute;inset:0;pointer-events:none
}
.fuji-carriage::before{
  content:"";position:absolute;inset:0;
  clip-path:polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,var(--wall-x) var(--wall-top),var(--wall-x) var(--wall-bottom),calc(100% - var(--wall-x)) var(--wall-bottom),calc(100% - var(--wall-x)) var(--wall-top),var(--wall-x) var(--wall-top));
  background:
    linear-gradient(90deg,#342b294d,transparent 12% 88%,#342b294d),
    radial-gradient(ellipse at 58% 2%,#fff0c16e,transparent 62%),
    repeating-linear-gradient(110deg,#38281906 0 1px,transparent 1px 4px),
    linear-gradient(180deg,#686052 0,#a19783 7px,#d5cbb3 8px,#c0b8a2 65%,#a29982 calc(100% - var(--bottom) + 22px),#87715b 100%)
}
.fuji-carriage::after{
  content:"";position:absolute;left:0;right:0;top:25px;height:2px;
  background:#7e75687d;box-shadow:0 1px #efe6cf9e
}
.fuji-apron{
  position:absolute;inset:auto 0 0;height:calc(var(--bottom) - 7px);
  border-top:3px solid #6b4934;
  background:
    linear-gradient(90deg,#38291e4d,transparent 16%,#f8cf8f1c 60%,#372a2259),
    repeating-linear-gradient(2deg,transparent 0 7px,#341e181c 8px,transparent 10px 15px),
    linear-gradient(#ab8361,#7c5844 16%,#694938);
  box-shadow:inset 0 1px #d6ab7c,inset 0 14px 18px #3a241a50
}
.fuji-pane{
  position:absolute;inset:var(--top) var(--side) var(--bottom);box-sizing:border-box;
  border:var(--frame) solid;border-color:#e6ddc3 #a49c89 #776e5e #c1b8a3;
  border-radius:clamp(17px,2.2vw,30px);
  box-shadow:0 0 0 1px #554e40,0 2px 0 2px #857b66,0 7px 14px #3e302964;
}
.fuji-glass{
  position:absolute;inset:-1px;overflow:hidden;border:clamp(4px,.6vw,8px) solid #333b39;
  border-radius:clamp(10px,1.25vw,18px);
  box-shadow:0 1px 0 1px #ebe0c5b8,0 -2px 0 1px #6b6659,inset 0 4px 8px #16222462,inset 0 -3px 11px #20353962;
  background:linear-gradient(160deg,#fff7d51a,transparent 30% 68%,#8eaeb421);
}
.fuji-glass::after{
  content:"";position:absolute;inset:-15% -22%;
  background:linear-gradient(115deg,transparent 0 19%,#fff4d600 21%,#fff4d61f 27%,#fffdf30d 32%,transparent 34% 68%,#e3f5ec12 73%,#f5faf708 78%,transparent 80%);
  transform:translateX(var(--fuji-reflection,0%))
}
.fuji-sill{
  position:absolute;left:calc(var(--side) - 12px);right:calc(var(--side) - 12px);
  bottom:calc(var(--bottom) - 11px);height:16px;border-radius:3px 3px 5px 5px;
  background:linear-gradient(#dfbb8b 0 12%,#b7865d 14% 51%,#865a42 55%,#6f4937);
  box-shadow:0 1px 0 #523527,0 7px 12px #30201578
}
.fuji-catches{
  position:absolute;left:calc(var(--side) + var(--frame) + 12px);right:calc(var(--side) + var(--frame) + 12px);
  bottom:calc(var(--bottom) + var(--frame));display:flex;justify-content:space-between
}
.fuji-catches::before,.fuji-catches::after{
  content:"";width:clamp(21px,3vw,38px);height:11px;border-radius:2px 2px 1px 1px;
  background:
    radial-gradient(circle at 20% 70%,#473e34 0 1px,transparent 1.5px),
    radial-gradient(circle at 80% 70%,#473e34 0 1px,transparent 1.5px),
    linear-gradient(#e6ddc6 0 15%,#aaa28c 17% 40%,#7b7462 44%,#a79c86 65%,#695f50);
  box-shadow:0 2px 3px #22282280,inset 0 1px #f3eacb;
}
.fuji-seat{
  position:absolute;bottom:-8%;left:-4%;width:clamp(116px,25vw,400px);height:19%;
  border-radius:16% 37% 0 0;border:1px solid #263937;
  background:
    repeating-linear-gradient(111deg,#d1cdb208 0 1px,transparent 1px 4px),
    linear-gradient(155deg,#52736d,#344d4b 41%,#203438 85%);
  box-shadow:inset 0 3px #a8ba9844,inset 0 -4px 14px #253b38,5px -2px 12px #3b292a55
}
.fuji-seat::after{
  content:"";position:absolute;inset:6px 6px 0 0;border-top:1px solid #b7b79357;border-right:1px solid #b7b79339;
  border-radius:16% 54% 0 0
}
@media(max-width:600px) and (orientation:portrait){
  .fuji-carriage{--side:4.4vw;--top:11dvh;--bottom:23dvh}
  .fuji-carriage::after{top:calc(var(--top) / 2)}
  .fuji-sill{height:13px;bottom:calc(var(--bottom) - 8px);left:calc(var(--side) - 6px);right:calc(var(--side) - 6px)}
  .fuji-seat{height:20%;width:40vw}
}
@media(prefers-reduced-motion:reduce){.fuji-glass::after{transform:none}}
.fuji-ride-controls{position:absolute;bottom:clamp(12px,5vh,55px);right:8%;left:8%;display:flex;justify-content:flex-end;align-items:center;gap:10px;z-index:1}
.fuji-ride-controls button{padding:8px 15px;border:1px solid #f2eee556;border-radius:999px;background:#332820ed;color:inherit;font:inherit;cursor:pointer}
.fuji-ride-controls button:hover,.fuji-ride-controls button:focus-visible{background:#594639}
.fuji-loading{border-radius:999px;background:#262d31e0;padding:8px 14px}
.fuji-fade{position:absolute;inset:0;background:#252b2f;pointer-events:none;z-index:2}
`;

export function createRailwayView(container: HTMLElement, skip: () => void) {
  const style = document.createElement("style");
  style.textContent = CSS;
  const root = document.createElement("div");
  root.className = "fuji-ride";
  root.hidden = true;
  const carriage = document.createElement("div");
  carriage.className = "fuji-carriage";
  carriage.setAttribute("aria-hidden", "true");
  const part = (name: string, parent: HTMLElement): HTMLElement => {
    const node = document.createElement("div");
    node.className = name;
    parent.append(node);
    return node;
  };
  part("fuji-apron", carriage);
  const pane = part("fuji-pane", carriage);
  part("fuji-glass", pane);
  part("fuji-sill", carriage);
  part("fuji-catches", carriage);
  part("fuji-seat", carriage);
  const fade = document.createElement("div");
  fade.className = "fuji-fade";
  fade.setAttribute("aria-hidden", "true");
  const controls = document.createElement("div");
  controls.className = "fuji-ride-controls";
  const status = document.createElement("span");
  status.className = "fuji-loading";
  status.setAttribute("role", "status");
  const button = document.createElement("button");
  button.type = "button";
  button.addEventListener("click", skip);
  controls.append(status, button);
  root.append(carriage, controls, fade);
  container.append(style, root);
  return (frame: TrainFrame | undefined, loading: boolean, messages: Messages["railway"]): void => {
    const active = frame !== undefined;
    root.hidden = !active;
    container.classList.toggle("fuji-riding", active);
    if (!frame) return;
    carriage.hidden = !frame.windowView;
    if (frame.windowView) {
      const reflection = Math.sin(frame.routeProgress * Math.PI * 2) * 6;
      pane.style.setProperty("--fuji-reflection", `${reflection.toFixed(2)}%`);
    }
    fade.style.opacity = String(frame.fade);
    status.hidden = !loading;
    button.hidden = loading || !frame.windowView;
    if (status.textContent !== messages.preparing) status.textContent = messages.preparing;
    if (button.textContent !== messages.skip) button.textContent = messages.skip;
  };
}
