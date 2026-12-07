/**
 * Returns the given serial port path without secrets that may be embedded in it.
 * Plain device paths are returned unchanged. For URLs like `esphome://host:6053?key=...`,
 * the query string and any credentials are removed.
 */
export function stripSecretsFromPortPath(path: string): string {
	if (!path.includes("://")) return path;

	let url: URL;
	try {
		url = new URL(path);
	} catch {
		// Remove everything that could contain a secret from paths that are not valid URLs
		return path.replace(/\?.*$/, "").replace(/\/\/[^/]*@/, "//");
	}
	url.search = "";
	url.hash = "";
	url.username = "";
	url.password = "";
	return url.href;
}
