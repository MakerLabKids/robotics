// The robot link host: kept by the shell page (robot.html), which shows the robot
// pages (Sticks, Blockly, Tune, ...) one at a time in a frame. The page in the frame asks
// for a serial port or a Bluetooth device as always (robot-client.js stands in for
// navigator.serial and navigator.bluetooth there); the port or device itself belongs to
// this window, which stays put while the frame goes from page to page. So the robot is
// connected once and stays connected from Sticks to Blockly to Tune.
//
// One link at a time: a USB / classic-Bluetooth serial port (Web Serial) or a Bluetooth LE
// device (Web Bluetooth). Serial bytes are read here, by one reader, and handed to every
// page listening; writes go through one writer. Bluetooth LE objects are handed to the
// page as they are (the client wraps them and takes its listeners off when the page goes).
(function () {
  "use strict";

  var frame = null;           // the shell's <iframe>
  var usb = { port: null, open: false, reader: null, writer: null };
  var ble = { device: null };
  var listeners = [];         // { doc, onData, onEnd }: pages reading the serial port
  var lostListeners = [];     // { doc, fn }: pages told when the serial port goes away

  function currentDoc() {
    try { return frame && frame.contentDocument; } catch (error) { return null; }
  }
  // A listener from a page that has gone is dropped, never called.
  function live(entry) { return entry.doc === currentDoc(); }

  function dispatch(bytes) {
    listeners = listeners.filter(live);
    listeners.slice().forEach(function (entry) {
      try { entry.onData(bytes); } catch (error) { /* that page is going */ }
    });
  }

  function endSerial(error) {
    var wasOpen = usb.open;
    usb.open = false;
    usb.reader = null;
    usb.writer = null;
    var ended = listeners.filter(live);
    listeners = [];
    ended.forEach(function (entry) {
      try { entry.onEnd(error || null); } catch (ignored) { /* that page is going */ }
    });
    if (wasOpen && error) {
      lostListeners.filter(live).forEach(function (entry) {
        try { entry.fn({ type: "disconnect" }); } catch (ignored) { /* that page is going */ }
      });
    }
  }

  function pump(reader) {
    reader.read().then(function (result) {
      if (result.done || reader !== usb.reader) {
        return;
      }
      dispatch(result.value);
      pump(reader);
    }).catch(function (error) {
      if (reader === usb.reader) {
        endSerial(error);
      }
    });
  }

  var host = {
    hasSerial: Boolean(navigator.serial),
    hasBluetooth: Boolean(navigator.bluetooth),

    // "usb" (any serial port, USB or classic Bluetooth), "ble", or "" when nothing is connected
    kind: function () {
      if (usb.open) {
        return "usb";
      }
      if (ble.device && ble.device.gatt && ble.device.gatt.connected) {
        return "ble";
      }
      return "";
    },
    name: function () {
      return host.kind() === "ble" ? ble.device.name || "" : "";
    },

    // ---- serial ----
    requestPort: function (options) {
      if (usb.open && usb.port) {
        return Promise.resolve(usb.port);          // already connected: no list, no reset
      }
      return navigator.serial.requestPort(options);
    },
    portOpen: function (port) { return usb.open && usb.port === port; },
    openPort: function (port, options) {
      if (usb.open && usb.port === port) {
        return Promise.resolve();
      }
      if (usb.open) {
        return Promise.reject(new DOMException("Another port is open.", "InvalidStateError"));
      }
      return port.open(options).then(function () {
        usb.port = port;
        usb.open = true;
        usb.writer = port.writable.getWriter();
        usb.reader = port.readable.getReader();
        if (!port.mlkWatched) {
          port.mlkWatched = true;
          port.addEventListener("disconnect", function () {
            if (usb.port === port && usb.open) {
              endSerial(new Error("USB unplugged"));
            }
          });
        }
        pump(usb.reader);
      });
    },
    write: function (bytes) {
      if (!usb.open || !usb.writer) {
        return Promise.reject(new Error("not connected"));
      }
      return usb.writer.write(new Uint8Array(bytes));
    },
    closePort: function (port) {
      if (!usb.open || usb.port !== port) {
        return Promise.resolve();
      }
      var reader = usb.reader, writer = usb.writer;
      endSerial(null);
      return reader.cancel().catch(function () {}).then(function () {
        writer.releaseLock();
        reader.releaseLock();
        return port.close();
      }).catch(function () {});
    },
    // a page reads the port: returns the function that stops it
    listen: function (doc, onData, onEnd) {
      var entry = { doc: doc, onData: onData, onEnd: onEnd };
      listeners.push(entry);
      return function () { listeners = listeners.filter(function (e) { return e !== entry; }); };
    },
    onPortLost: function (doc, fn) {
      var entry = { doc: doc, fn: fn };
      lostListeners.push(entry);
      return function () { lostListeners = lostListeners.filter(function (e) { return e !== entry; }); };
    },

    // ---- Bluetooth LE ----
    requestDevice: function (options) {
      if (ble.device && ble.device.gatt && ble.device.gatt.connected) {
        return Promise.resolve(ble.device);       // already connected: no list
      }
      return navigator.bluetooth.requestDevice(options).then(function (device) {
        ble.device = device;
        return device;
      });
    },
    getAvailability: function () {
      return navigator.bluetooth && navigator.bluetooth.getAvailability ? navigator.bluetooth.getAvailability() : Promise.resolve(true);
    },

    // Leaving the shell altogether (or closing the tab): close the link first. Chrome on
    // Android crashes when a page leaves with a Bluetooth or serial connection open.
    closeAll: function () {
      if (usb.open) {
        try { usb.writer.write(new TextEncoder().encode("xx")); } catch (error) { /* going anyway */ }
        host.closePort(usb.port);
      }
      if (ble.device && ble.device.gatt && ble.device.gatt.connected) {
        try { ble.device.gatt.disconnect(); } catch (error) { /* going anyway */ }
      }
    },

    attach: function (iframe) { frame = iframe; }
  };

  window.mlkRobotHost = host;
})();

// The site's service worker (sw.js): the robot pages and the soccer referee page keep working
// with no internet once they have been opened here. Not in a test browser, unless ?sw=1.
if ("serviceWorker" in navigator && (!navigator.webdriver || /[?&]sw=1(&|$)/.test(location.search))) {
  navigator.serviceWorker.register("/sw.js").catch(function () { /* not https, or not allowed: the pages work as before */ });
}
