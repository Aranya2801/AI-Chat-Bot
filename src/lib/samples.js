// The fictional documents from the retrieval eval, used by the static demo
// so a visitor can try document Q&A without uploading anything.
import handbook from "../../eval/corpus/handbook.md?raw";
import kestrel from "../../eval/corpus/kestrel_manual.md?raw";
import ledgerly from "../../eval/corpus/ledgerly_api.md?raw";

const SAMPLES = [
  ["handbook.md", handbook],
  ["kestrel_manual.md", kestrel],
  ["ledgerly_api.md", ledgerly],
];

// skips any sample that is already loaded
export function sampleFiles(loadedNames = []) {
  return SAMPLES.filter(([name]) => !loadedNames.includes(name)).map(
    ([name, text]) => new File([text], name, { type: "text/markdown" })
  );
}
