// Avatar characters for VisionXSci (original drawings, 64x64).
// Usage: <Avatar name="Robot" color="#2f6bff" size={72} />

export const AVATAR_NAMES = ["Robot","Astronaut","Fox","Cat","Owl","Alien","Scientist","Dino","Panda","Bunny","Penguin","Frog","Octopus","Wizard","Ninja","Bear","Ghost","Lion","Whale"];

const PATHS = {
  Robot: "<rect x=\"16\" y=\"20\" width=\"32\" height=\"26\" rx=\"8\" fill=\"#ffffff\"/><rect x=\"30\" y=\"10\" width=\"4\" height=\"10\" fill=\"#ffffff\"/><circle cx=\"32\" cy=\"9\" r=\"4\" fill=\"#ffc93c\"/><circle cx=\"25\" cy=\"32\" r=\"4\" fill=\"#0f1c2e\"/><circle cx=\"39\" cy=\"32\" r=\"4\" fill=\"#0f1c2e\"/><rect x=\"24\" y=\"39\" width=\"16\" height=\"3\" rx=\"1.5\" fill=\"#0f1c2e\"/>",
  Astronaut: "<circle cx=\"32\" cy=\"32\" r=\"19\" fill=\"#ffffff\"/><rect x=\"20\" y=\"24\" width=\"24\" height=\"17\" rx=\"8\" fill=\"#0f1c2e\"/><circle cx=\"27\" cy=\"30\" r=\"2.5\" fill=\"#7fe3ff\"/><path d=\"M24 36q8 5 16 0\" stroke=\"#7fe3ff\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>",
  Fox: "<path d=\"M12 14l14 10h12l14-10-3 24q-5 14-17 14T15 38z\" fill=\"#ff9d3d\"/><path d=\"M24 40q8 10 16 0l-4 8h-8z\" fill=\"#ffffff\"/><circle cx=\"25\" cy=\"33\" r=\"2.6\" fill=\"#0f1c2e\"/><circle cx=\"39\" cy=\"33\" r=\"2.6\" fill=\"#0f1c2e\"/><circle cx=\"32\" cy=\"42\" r=\"2.4\" fill=\"#0f1c2e\"/>",
  Cat: "<path d=\"M14 12l12 10h12l12-10v22q0 16-18 16T14 34z\" fill=\"#c9d3e0\"/><circle cx=\"25\" cy=\"32\" r=\"3\" fill=\"#0f1c2e\"/><circle cx=\"39\" cy=\"32\" r=\"3\" fill=\"#0f1c2e\"/><path d=\"M29 40l3 3 3-3z\" fill=\"#ff7a90\"/><path d=\"M12 38h10M42 38h10M13 44l9-3M51 44l-9-3\" stroke=\"#0f1c2e\" stroke-width=\"1.6\" stroke-linecap=\"round\"/>",
  Owl: "<ellipse cx=\"32\" cy=\"35\" rx=\"19\" ry=\"21\" fill=\"#a9825a\"/><circle cx=\"24\" cy=\"30\" r=\"8\" fill=\"#ffffff\"/><circle cx=\"40\" cy=\"30\" r=\"8\" fill=\"#ffffff\"/><circle cx=\"24\" cy=\"30\" r=\"3.5\" fill=\"#0f1c2e\"/><circle cx=\"40\" cy=\"30\" r=\"3.5\" fill=\"#0f1c2e\"/><path d=\"M29 38l3 6 3-6z\" fill=\"#ffc93c\"/><path d=\"M16 18l6 6M48 18l-6 6\" stroke=\"#a9825a\" stroke-width=\"5\" stroke-linecap=\"round\"/>",
  Alien: "<path d=\"M32 10q20 0 20 22 0 14-20 22Q12 46 12 32q0-22 20-22z\" fill=\"#7be495\"/><ellipse cx=\"24\" cy=\"32\" rx=\"5\" ry=\"8\" transform=\"rotate(-20 24 32)\" fill=\"#0f1c2e\"/><ellipse cx=\"40\" cy=\"32\" rx=\"5\" ry=\"8\" transform=\"rotate(20 40 32)\" fill=\"#0f1c2e\"/><path d=\"M28 45q4 3 8 0\" stroke=\"#0f1c2e\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>",
  Scientist: "<path d=\"M14 30q0-16 18-16t18 16z\" fill=\"#6b4a2f\"/><circle cx=\"32\" cy=\"36\" r=\"16\" fill=\"#f3c9a4\"/><path d=\"M14 32q0-18 18-18t18 18q-8-6-18-6t-18 6z\" fill=\"#6b4a2f\"/><rect x=\"18\" y=\"31\" width=\"12\" height=\"9\" rx=\"4\" fill=\"#bfe9ff\" stroke=\"#0f1c2e\" stroke-width=\"2\"/><rect x=\"34\" y=\"31\" width=\"12\" height=\"9\" rx=\"4\" fill=\"#bfe9ff\" stroke=\"#0f1c2e\" stroke-width=\"2\"/><path d=\"M28 36h8\" stroke=\"#0f1c2e\" stroke-width=\"2\"/><path d=\"M26 47q6 4 12 0\" stroke=\"#0f1c2e\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>",
  Dino: "<path d=\"M14 40q0-22 20-22 14 0 16 14 0 14-14 16H20q-6 0-6-8z\" fill=\"#58c277\"/><path d=\"M26 18l3-6 3 6M34 18l3-6 3 6\" fill=\"#58c277\"/><circle cx=\"36\" cy=\"30\" r=\"3\" fill=\"#0f1c2e\"/><path d=\"M30 42q6 4 14 0\" stroke=\"#0f1c2e\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>",
  Panda: "<circle cx=\"17\" cy=\"18\" r=\"8\" fill=\"#0f1c2e\"/><circle cx=\"47\" cy=\"18\" r=\"8\" fill=\"#0f1c2e\"/><circle cx=\"32\" cy=\"34\" r=\"20\" fill=\"#ffffff\"/><ellipse cx=\"24\" cy=\"32\" rx=\"5\" ry=\"7\" transform=\"rotate(20 24 32)\" fill=\"#0f1c2e\"/><ellipse cx=\"40\" cy=\"32\" rx=\"5\" ry=\"7\" transform=\"rotate(-20 40 32)\" fill=\"#0f1c2e\"/><circle cx=\"24\" cy=\"32\" r=\"1.8\" fill=\"#ffffff\"/><circle cx=\"40\" cy=\"32\" r=\"1.8\" fill=\"#ffffff\"/><ellipse cx=\"32\" cy=\"42\" rx=\"3\" ry=\"2\" fill=\"#0f1c2e\"/>",
  Bunny: "<ellipse cx=\"23\" cy=\"16\" rx=\"5\" ry=\"14\" fill=\"#ffd6e0\"/><ellipse cx=\"41\" cy=\"16\" rx=\"5\" ry=\"14\" fill=\"#ffd6e0\"/><circle cx=\"32\" cy=\"38\" r=\"18\" fill=\"#ffffff\"/><circle cx=\"25\" cy=\"36\" r=\"2.6\" fill=\"#0f1c2e\"/><circle cx=\"39\" cy=\"36\" r=\"2.6\" fill=\"#0f1c2e\"/><path d=\"M29 43l3 2 3-2z\" fill=\"#ff7a90\"/><path d=\"M32 45v3\" stroke=\"#0f1c2e\" stroke-width=\"1.6\"/>",
  Penguin: "<ellipse cx=\"32\" cy=\"34\" rx=\"19\" ry=\"22\" fill=\"#0f1c2e\"/><ellipse cx=\"32\" cy=\"40\" rx=\"12\" ry=\"15\" fill=\"#ffffff\"/><circle cx=\"26\" cy=\"27\" r=\"3\" fill=\"#ffffff\"/><circle cx=\"38\" cy=\"27\" r=\"3\" fill=\"#ffffff\"/><circle cx=\"26\" cy=\"27\" r=\"1.4\" fill=\"#0f1c2e\"/><circle cx=\"38\" cy=\"27\" r=\"1.4\" fill=\"#0f1c2e\"/><path d=\"M28 33l4 5 4-5z\" fill=\"#ffb02e\"/>",
  Frog: "<circle cx=\"21\" cy=\"21\" r=\"9\" fill=\"#5fcf80\"/><circle cx=\"43\" cy=\"21\" r=\"9\" fill=\"#5fcf80\"/><ellipse cx=\"32\" cy=\"38\" rx=\"21\" ry=\"17\" fill=\"#5fcf80\"/><circle cx=\"21\" cy=\"21\" r=\"5\" fill=\"#ffffff\"/><circle cx=\"43\" cy=\"21\" r=\"5\" fill=\"#ffffff\"/><circle cx=\"21\" cy=\"21\" r=\"2.4\" fill=\"#0f1c2e\"/><circle cx=\"43\" cy=\"21\" r=\"2.4\" fill=\"#0f1c2e\"/><path d=\"M20 42q12 8 24 0\" stroke=\"#0f1c2e\" stroke-width=\"2.2\" fill=\"none\" stroke-linecap=\"round\"/>",
  Octopus: "<path d=\"M14 34q0-22 18-22t18 22v6q-3 8-6 2-3 8-6 0-3 8-6 0-3 8-6-0-3 6-6-2z\" fill=\"#b57bff\"/><circle cx=\"25\" cy=\"30\" r=\"3.4\" fill=\"#ffffff\"/><circle cx=\"39\" cy=\"30\" r=\"3.4\" fill=\"#ffffff\"/><circle cx=\"25\" cy=\"30\" r=\"1.6\" fill=\"#0f1c2e\"/><circle cx=\"39\" cy=\"30\" r=\"1.6\" fill=\"#0f1c2e\"/><path d=\"M28 38q4 3 8 0\" stroke=\"#0f1c2e\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>",
  Wizard: "<path d=\"M32 4l14 30H18z\" fill=\"#5b3fd1\"/><ellipse cx=\"32\" cy=\"34\" rx=\"22\" ry=\"5\" fill=\"#4a31b3\"/><circle cx=\"32\" cy=\"14\" r=\"2.4\" fill=\"#ffd54a\"/><circle cx=\"32\" cy=\"44\" r=\"12\" fill=\"#f3c9a4\"/><path d=\"M22 48q10 16 20 0q-10 4-20 0z\" fill=\"#ffffff\"/><circle cx=\"27\" cy=\"43\" r=\"1.8\" fill=\"#0f1c2e\"/><circle cx=\"37\" cy=\"43\" r=\"1.8\" fill=\"#0f1c2e\"/>",
  Ninja: "<circle cx=\"32\" cy=\"34\" r=\"19\" fill=\"#0f1c2e\"/><rect x=\"14\" y=\"26\" width=\"36\" height=\"12\" rx=\"6\" fill=\"#f3c9a4\"/><circle cx=\"25\" cy=\"32\" r=\"2.4\" fill=\"#0f1c2e\"/><circle cx=\"39\" cy=\"32\" r=\"2.4\" fill=\"#0f1c2e\"/><path d=\"M48 24l10 4-8 4z\" fill=\"#ff4d5e\"/><path d=\"M14 22h36\" stroke=\"#ff4d5e\" stroke-width=\"4\"/>",
  Bear: "<circle cx=\"16\" cy=\"19\" r=\"7\" fill=\"#a0724a\"/><circle cx=\"48\" cy=\"19\" r=\"7\" fill=\"#a0724a\"/><circle cx=\"32\" cy=\"35\" r=\"20\" fill=\"#a0724a\"/><ellipse cx=\"32\" cy=\"42\" rx=\"9\" ry=\"7\" fill=\"#e6c7a3\"/><circle cx=\"24\" cy=\"31\" r=\"2.6\" fill=\"#0f1c2e\"/><circle cx=\"40\" cy=\"31\" r=\"2.6\" fill=\"#0f1c2e\"/><ellipse cx=\"32\" cy=\"40\" rx=\"3\" ry=\"2.2\" fill=\"#0f1c2e\"/>",
  Ghost: "<path d=\"M14 54V30q0-18 18-18t18 18v24l-6-5-6 5-6-5-6 5-6-5z\" fill=\"#ffffff\"/><circle cx=\"25\" cy=\"30\" r=\"3\" fill=\"#0f1c2e\"/><circle cx=\"39\" cy=\"30\" r=\"3\" fill=\"#0f1c2e\"/><ellipse cx=\"32\" cy=\"40\" rx=\"3.5\" ry=\"4.5\" fill=\"#0f1c2e\"/>",
  Lion: "<circle cx=\"32\" cy=\"33\" r=\"25\" fill=\"#e8892b\"/><circle cx=\"32\" cy=\"35\" r=\"17\" fill=\"#ffcf7a\"/><circle cx=\"26\" cy=\"32\" r=\"2.4\" fill=\"#0f1c2e\"/><circle cx=\"38\" cy=\"32\" r=\"2.4\" fill=\"#0f1c2e\"/><path d=\"M29 40l3 3 3-3z\" fill=\"#0f1c2e\"/><path d=\"M32 43q-3 4-7 2M32 43q3 4 7 2\" stroke=\"#0f1c2e\" stroke-width=\"1.8\" fill=\"none\" stroke-linecap=\"round\"/>",
  Whale: "<path d=\"M8 36q0-18 22-18 18 0 26 12-4 2-8 0-2 10-14 16Q8 52 8 36z\" fill=\"#4aa8ff\"/><path d=\"M52 18q4-6 8-4-2 6-8 8z\" fill=\"#4aa8ff\"/><circle cx=\"24\" cy=\"32\" r=\"2.6\" fill=\"#0f1c2e\"/><path d=\"M16 42q10 6 22 0\" stroke=\"#ffffff\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M28 18q-2-8 4-9M28 18q4-8-2-10\" stroke=\"#a6dcff\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/>",
};

export const AVATAR_COLORS = ["#2f6bff", "#00b894", "#ff4d5e", "#f5a524", "#8b5cf6", "#0f1c2e"];

export function Avatar({ name = "Robot", color = "#2f6bff", size = 64, letter = "" }) {
  const art = PATHS[name];
  return (
    <span
      style={{ width: size, height: size, borderRadius: "50%", background: color, display: "inline-grid", placeItems: "center", overflow: "hidden", flex: "none", color: "#fff", fontWeight: 700, fontSize: size * 0.42 }}
      aria-hidden="true"
    >
      {art ? (
        <svg viewBox="0 0 64 64" width="100%" height="100%" dangerouslySetInnerHTML={{ __html: art }} />
      ) : (
        letter
      )}
    </span>
  );
}

export default Avatar;