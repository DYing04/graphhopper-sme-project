// Monaco, the map used by the demo server and the sample track
var START_VIEW = {center: [43.7384, 7.4246], zoom: 14};
var SAMPLE_TRACK_URL = 'monaco-sample-track.gpx';

document.addEventListener('DOMContentLoaded', function () {
    var mmMap = createMap('map-matching-map');
    var mmClient = new GraphHopperMapMatching(/*{host: "https://graphhopper.com/api/1/", key: ""}*/);
    setup(mmMap, mmClient);
});

function setup(map, mmClient) {
    var statusEl = document.getElementById('status');
    var vehicleSelect = document.getElementById('vehicle-input');
    var accuracyInput = document.getElementById('accuracy-input');
    var fileInput = document.getElementById('matching-file-input');
    var sampleButton = document.getElementById('sample-button');
    var matchButton = document.getElementById('match-button');

    map.setView(START_VIEW.center, START_VIEW.zoom);

    var routeLayer = L.geoJson().addTo(map);
    routeLayer.options = {
        // use style provided by the 'properties' entry of the geojson added by addDataToRoutingLayer
        style: function (feature) {
            return feature.properties && feature.properties.style;
        }};

    // show a message and scroll the panel to it: on a phone the panel is short and the message is at the bottom
    function status(kind, text) {
        GHDemo[kind](statusEl, text);
        statusEl.scrollIntoView({block: 'nearest'});
    }

    // zoom to the track, keeping it out from under the panel (left on a laptop, bottom half on a phone)
    function fitToTrack(bounds) {
        var size = map.getSize();
        var phone = window.matchMedia('(max-width: 700px)').matches;
        map.fitBounds(bounds, phone
                ? {paddingTopLeft: [20, 20], paddingBottomRight: [20, size.y / 2 + 20]}
                : {paddingTopLeft: [Math.min(340, size.x / 2), 20], paddingBottomRight: [60, 20]});
    }

    // the GPX text of the track that is shown now, so it can be matched again with other settings
    var currentGpx = null;

    // fill the vehicle list with the profiles of this server
    GHDemo.fetchJson(mmClient.host + 'info').then(function (json) {
        var profiles = (json.profiles || []).map(function (p) {
            return p.name;
        });
        if (profiles.length > 0) {
            vehicleSelect.innerHTML = '';
            profiles.forEach(function (name) {
                var option = document.createElement('option');
                option.value = name;
                option.textContent = name;
                vehicleSelect.appendChild(option);
            });
        }
        // the server has no data for Monaco: show the area it has instead
        var bbox = json.bbox;
        if (bbox && !L.latLngBounds([bbox[1], bbox[0]], [bbox[3], bbox[2]]).contains(START_VIEW.center))
            map.fitBounds([[bbox[1], bbox[0]], [bbox[3], bbox[2]]]);
    }).catch(function (e) {
        status('showError', 'Could not load the vehicle list from the server, so only car can be used. ' + e.message);
    });

    // Reads the GPX text and returns the GPS track as GeoJSON, or an error message for the user.
    function readTrack(content) {
        var dom = (new DOMParser()).parseFromString(content, 'text/xml');
        if (dom.getElementsByTagName('parsererror').length > 0 || dom.documentElement.localName !== 'gpx')
            return {error: 'This file is not a GPX file. Choose a .gpx file exported from a GPS device or app.'};

        var trackPoints = dom.getElementsByTagNameNS('*', 'trkpt').length;
        if (trackPoints === 0)
            return {error: 'This GPX file has no GPS track (no <trkpt> points). It may only have waypoints or a planned route. '
                    + 'Map matching needs a recorded track.'};
        if (trackPoints < 2)
            return {error: 'This GPS track has only 1 point. Map matching needs at least 2 points.'};

        var geojson = toGeoJSON.gpx(dom);
        var tracks = geojson.features.filter(function (f) {
            return f.geometry && /LineString/.test(f.geometry.type);
        });
        if (tracks.length === 0)
            return {error: 'The GPS track in this file could not be read.'};
        return {track: {type: 'FeatureCollection', features: tracks}};
    }

    // turn a GraphHopper error into a sentence a user understands
    function describeError(message) {
        if (/sequence is broken|cannot find|could not find|out of bounds/i.test(message))
            return 'The track could not be matched to the roads. Is it inside the area of the map data, '
                    + 'and is the vehicle right for it? Server message: ' + message;
        return 'The track could not be matched. ' + message;
    }

    // true while the server is matching; the inputs are locked so a second match cannot start
    // and leave two routes on the map or a message for the wrong vehicle
    var busy = false;

    function setBusy(value) {
        busy = value;
        vehicleSelect.disabled = busy;
        sampleButton.disabled = busy;
        matchButton.disabled = busy;
        fileInput.disabled = busy;
    }

    // Shows the GPS track, then sends it to the server. Nothing is sent if the file is not a GPS track.
    function showAndMatch(content) {
        var result = readTrack(content);
        if (result.error) {
            currentGpx = null;
            routeLayer.clearLayers();
            status('showError', result.error);
            return;
        }
        currentGpx = content;
        routeLayer.clearLayers();
        result.track.features.forEach(function (f) {
            f.properties = {style: {color: "black", weight: 2, opacity: 0.9}};
        });
        routeLayer.addData(result.track);
        fitToTrack(routeLayer.getBounds());
        match();
    }

    function match() {
        if (busy)
            return;
        if (!currentGpx) {
            status('showError', 'Choose a GPX file or press Try a sample track first.');
            return;
        }
        var gpsAccuracy = Number(accuracyInput.value);
        if (!(gpsAccuracy >= 1)) {
            status('showError', 'Enter a GPS accuracy of 1 metre or more.');
            accuracyInput.focus();
            return;
        }

        // remove an older matched route, keep the GPS track
        routeLayer.eachLayer(function (layer) {
            if (layer.feature && layer.feature.properties.matched)
                routeLayer.removeLayer(layer);
        });

        mmClient.vehicle = vehicleSelect.value || "car";
        status('showLoading', 'Matching the track to the roads…');
        setBusy(true);
        mmClient.doRequest(currentGpx, function (json) {
            setBusy(false);
            if (json.message) {
                status('showError', describeError(json.message));
            } else if (json.paths && json.paths.length > 0) {
                var mm = json.map_matching;
                var error = (100 * Math.abs(1 - mm.distance / mm.original_distance));
                error = Math.floor(error * 100) / 100.0;
                status('showInfo', "Matched with " + error + "% difference: "
                        + "route " + Math.floor(mm.distance) + " m, GPS track " + Math.floor(mm.original_distance) + " m.");
                var matchedPath = json.paths[0];
                var geojsonFeature = {
                    type: "Feature",
                    geometry: matchedPath.points,
                    properties: {matched: true, style: {color: "#00cc33", weight: 6, opacity: 0.4}}
                };
                routeLayer.addData(geojsonFeature);

                if (matchedPath.bbox) {
                    var minLon = matchedPath.bbox[0];
                    var minLat = matchedPath.bbox[1];
                    var maxLon = matchedPath.bbox[2];
                    var maxLat = matchedPath.bbox[3];
                    var tmpB = new L.LatLngBounds(new L.LatLng(minLat, minLon), new L.LatLng(maxLat, maxLon));
                    fitToTrack(tmpB);
                }
            } else {
                status('showError', 'The server did not return a matched route.');
            }
        }, {gps_accuracy: gpsAccuracy});
    }

    fileInput.addEventListener('change', function (e) {
        var file = e.target.files[0];
        if (!file)
            return;
        var reader = new FileReader();
        reader.onload = function (e) {
            showAndMatch(e.target.result);
        };
        reader.onerror = function () {
            status('showError', 'Could not read this file.');
        };
        reader.readAsText(file);
    });

    sampleButton.addEventListener('click', function () {
        fileInput.value = '';
        status('showLoading', 'Loading the sample track…');
        GHDemo.fetchChecked(SAMPLE_TRACK_URL).then(function (response) {
            return response.text();
        }).then(showAndMatch).catch(function (e) {
            status('showError', 'Could not load the sample track. ' + e.message);
        });
    });

    // the Match track button, or Enter in a field, matches the shown track again with the new settings
    document.getElementById('matching-form').addEventListener('submit', function (e) {
        e.preventDefault();
        match();
    });
    vehicleSelect.addEventListener('change', function () {
        if (currentGpx)
            match();
    });
}

GraphHopperMapMatching = function (args) {
    this.host = "/";
    this.basePath = "match";
    this.vehicle = "car";
    this.gps_accuracy = 20;
    this.data_type = "json";
    // stop waiting for the server after 20 seconds
    this.timeout = 20000;

    graphhopper.util.copyProperties(args, this);
};

GraphHopperMapMatching.prototype.doRequest = function (content, callback, reqArgs) {
    var that = this;
    var args = graphhopper.util.clone(that);
    if (reqArgs)
        args = graphhopper.util.copyProperties(reqArgs, args);

    var url = args.host + args.basePath + "?profile=" + encodeURIComponent(args.vehicle)
            + "&gps_accuracy=" + args.gps_accuracy
            + "&type=" + args.data_type;

    if (args.key)
        url += "&key=" + args.key;

    var controller = new AbortController();
    var timedOut = false;
    var timer = setTimeout(function () {
        timedOut = true;
        controller.abort();
    }, args.timeout);

    GHDemo.fetchJson(url, {
        method: "POST",
        headers: {"Content-Type": "application/xml"},
        body: content,
        signal: controller.signal
    }).then(function (json) {
        clearTimeout(timer);
        if (json.paths) {
            for (var i = 0; i < json.paths.length; i++) {
                var path = json.paths[i];
                // convert encoded polyline to geo json
                if (path.points_encoded) {
                    var tmpArray = graphhopper.util.decodePath(path.points, that.elevation);
                    path.points = {
                        "type": "LineString",
                        "coordinates": tmpArray
                    };
                }
            }
        }
        callback(json);

    }, function (e) {
        clearTimeout(timer);
        callback({
            "message": timedOut ? "The server took more than " + (args.timeout / 1000) + " seconds to answer." : e.message,
            "details": "Error for " + url
        });
    });
};


function createMap(divId) {
    var osmAttr = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

    var omniscale = L.tileLayer.wms('https://maps.omniscale.net/v1/mapmatching-23a1e8ea/tile', {
        layers: 'osm',
        attribution: osmAttr + ', &copy; <a href="http://maps.omniscale.com/">Omniscale</a>'
    });

    var osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: osmAttr
    });

    // OpenStreetMap is the default because the Omniscale API key is no longer valid
    // the zoom buttons go to the right, because the panel is at the top left
    var map = L.map(divId, {layers: [osm], zoomControl: false});
    L.control.zoom({position: 'topright'}).addTo(map);
    L.control.layers({"Omniscale": omniscale,
        "OpenStreetMap": osm, }).addTo(map);
    L.control.scale().addTo(map);
    return map;
}
