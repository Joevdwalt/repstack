export async function readJson(request: Request, maximum: number): Promise<{
    data: unknown;
} | {
    status: 400 | 413;
}> {
    const reader = request.body?.getReader();
    if (!reader)
        return { status: 400 };
    const bytes = new Uint8Array(maximum);
    let length = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                break;
            if (length + value.length > maximum) {
                await reader.cancel();
                return { status: 413 };
            }
            bytes.set(value, length);
            length += value.length;
        }
        return { data: JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))) };
    }
    catch {
        return { status: 400 };
    }
}
