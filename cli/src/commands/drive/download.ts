import { requestFile } from "../../api/request-file";
import { writeOperationRequest } from "../../api/write-operation-request";
import { DRIVE_ARGUMENT, NODE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { isOn } from "../../flags/is-on";
import { readArgument } from "../../flags/read-argument";
import { readFilledText } from "../../flags/read-filled-text";
import { saveFile } from "../../output/save-file";
import type { Command } from "../../types";

/** `agenticid drive download`. */
export const driveDownload: Command = {
  path: ["drive", "download"],
  summary: "Download a file's bytes",
  example: "agenticid drive download Research nd_abc123 --out report.pdf",
  positionals: [DRIVE_ARGUMENT, NODE_ARGUMENT],
  flags: [
    {
      name: "out",
      type: "string",
      description: "Save to this path (otherwise the bytes go to standard output)",
    },
    {
      name: "range",
      type: "string",
      description: "Only these bytes, as an HTTP range, such as bytes=0-1023",
    },
    {
      name: "attachment",
      type: "boolean",
      description: "Ask for the download form instead of the inline preview",
    },
  ],
  auth: true,
  run: async (context) => {
    const range = readFilledText(context, "range");
    const file = writeOperationRequest("GET /v1/drives/{id}/files/{nodeId}/content", {
      path: { id: await readDriveId(context), nodeId: readArgument(context, 1) },
      query: { download: isOn(context, "attachment") ? "1" : undefined },
    });
    const headers = range === undefined ? undefined : { range };
    await saveFile(context, await requestFile(context, { ...file, headers }));
  },
};
