export async function readInventoryResponse(response: Response) {
  const text = await response.text();
  let data: any;
  try {
    data = text.trim() ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw Object.assign(
      new Error(
        data?.error ||
          (response.status === 401
            ? "Email or password is incorrect."
            : "The inventory API is unavailable. Check the server and database connection."),
      ),
      { status: response.status },
    );
  }
  if (data === null || typeof data !== "object") {
    throw new Error("The inventory API returned an invalid response. Check the server and database connection.");
  }
  return data;
}
