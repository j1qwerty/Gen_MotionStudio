"""Start one local server, or reopen the existing one in the default browser."""
import threading
import time
import webbrowser
from urllib.request import urlopen

import uvicorn

URL = "http://127.0.0.1:8877"


def ready():
    try:
        with urlopen(URL + "/api/schema", timeout=2) as response:
            return b"Project" in response.read()
    except OSError:
        return False


def open_when_ready():
    for _ in range(80):
        if ready():
            webbrowser.open(URL)
            return
        time.sleep(.25)


if __name__ == "__main__":
    if ready():
        webbrowser.open(URL)
    else:
        print("MotionStudio runs at", URL, "— press Ctrl+C here to stop.")
        threading.Thread(target=open_when_ready,daemon=True).start()
        uvicorn.run("api.main:app",host="127.0.0.1",port=8877)


