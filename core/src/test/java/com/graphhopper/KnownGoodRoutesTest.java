package com.graphhopper;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.graphhopper.config.CHProfile;
import com.graphhopper.config.Profile;
import com.graphhopper.util.Instruction;
import com.graphhopper.util.Parameters;
import com.graphhopper.util.PointList;
import com.graphhopper.util.TurnCostsConfig;
import com.graphhopper.util.shapes.GHPoint;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Compares a fixed set of Monaco routes with the values recorded before the modernisation work.
 * <p>
 * To record the values again (only when a change of route is intended and reviewed), run this test
 * with -Dknowngood.record=true. The test then writes the file and fails on purpose, so that a recording
 * run can never pass. Review the diff of the route file, then run the test again without the flag.
 */
public class KnownGoodRoutesTest {

    private static final String MAP = "src/test/resources/com/graphhopper/reader/osm/monaco-p2.osm.pbf";
    private static final Path SRTM_TILE = Path.of("files/N43E007.hgt.zip");
    private static final Path ROUTES = Path.of("src/test/resources/com/graphhopper/routing/known-good-routes.json");
    private static final int EXPECTED_ROUTES = 50;
    private static final List<String> PROFILES = List.of("car", "car_tc", "bike", "foot");
    // routing.snap_preventions_default of config-example.yml. Only the web layer applies it, so it is set on each request here.
    private static final List<String> SNAP_PREVENTIONS = List.of("tunnel", "bridge", "ferry");
    private static final double DISTANCE_TOLERANCE = 0.001; // metres
    private static final double WEIGHT_TOLERANCE = 0.001;
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static GraphHopper hopper;

    @BeforeAll
    static void importMap(@TempDir Path tempDir) throws IOException {
        // The settings of config-example.yml, with these differences:
        // - CH for every profile, not only car, so that every profile is tested with CH on and off
        // - an extra profile car_tc with the turn costs that config-example.yml shows commented out for car
        // - SRTM elevation is read from a copy of the Monaco tile in core/files, so that the test needs no download
        //   and the elevation cache is written to a temporary folder, not to core/files
        // - a temporary graph folder, so that the graph is always imported fresh
        Path srtm = Files.createDirectories(tempDir.resolve("srtm"));
        Files.copy(SRTM_TILE, srtm.resolve(SRTM_TILE.getFileName()));
        GraphHopperConfig config = new GraphHopperConfig()
                .putObject("datareader.file", MAP)
                .putObject("graph.location", tempDir.resolve("graph").toString())
                .putObject("graph.elevation.provider", "srtm")
                .putObject("graph.elevation.cache_dir", srtm.toString())
                .putObject("import.osm.ignored_highways", "")
                .putObject("prepare.min_network_size", 200)
                .putObject("graph.encoded_values",
                        "car_access, car_average_speed, country, road_class, track_type, roundabout, max_speed, road_environment, " +
                                "foot_access, foot_average_speed, foot_priority, foot_road_access, sidewalk, hike_rating, average_slope, " +
                                "bike_access, bike_average_speed, bike_priority, bike_road_access, bike_network, mtb_rating, ferry_speed")
                .setProfiles(List.of(
                        profile("car", "car.json"),
                        profile("car_tc", "car.json").setTurnCostsConfig(new TurnCostsConfig(List.of("motorcar", "motor_vehicle"), 60)),
                        profile("bike", "bike.json", "bike_elevation.json"),
                        profile("foot", "foot.json", "foot_elevation.json")))
                .setCHProfiles(PROFILES.stream().map(CHProfile::new).toList());
        hopper = new GraphHopper().init(config);
        hopper.importOrLoad();
        // without these checks a lost preparation would go unnoticed, because the router then silently falls back to non-CH routing
        assertEquals(new HashSet<>(PROFILES), hopper.getCHGraphs().keySet(), "CH preparations");
        assertTrue(hopper.hasElevation(), "elevation");
    }

    @AfterAll
    static void close() {
        if (hopper != null)
            hopper.close();
    }

    private static Profile profile(String name, String... customModelFiles) {
        return new Profile(name).setCustomModel(null).putHint("custom_model_files", List.of(customModelFiles));
    }

    @Test
    void routesAreUnchanged() throws IOException {
        JsonNode routes = MAPPER.readTree(ROUTES.toFile());
        assertEquals(EXPECTED_ROUTES, routes.size(), "number of routes in " + ROUTES);
        Set<String> names = new HashSet<>();
        for (JsonNode route : routes)
            assertTrue(names.add(route.get("name").asText()), "duplicate route name " + route.get("name").asText());

        if (Boolean.getBoolean("knowngood.record")) {
            record(routes);
            fail("Recorded " + routes.size() + " routes to " + ROUTES + ". Review the diff, then run the test again without -Dknowngood.record");
        }

        List<String> differences = new ArrayList<>();
        for (JsonNode route : routes) {
            String name = route.get("name").asText();
            assertTrue(route.has("points"), name + ": no recorded values, record them first");
            ResponsePath path = calculate(route);
            double distance = route.get("distance").asDouble();
            double weight = route.get("weight").asDouble();
            long time = route.get("time").asLong();
            // written as !(x <= tolerance) so that NaN counts as a difference
            if (!(Math.abs(distance - path.getDistance()) <= DISTANCE_TOLERANCE))
                differences.add(String.format(Locale.ROOT, "%s: distance %.3f -> %.3f", name, distance, path.getDistance()));
            if (!(Math.abs(weight - path.getRouteWeight()) <= WEIGHT_TOLERANCE))
                differences.add(String.format(Locale.ROOT, "%s: weight %.3f -> %.3f", name, weight, path.getRouteWeight()));
            if (time != path.getTime())
                differences.add(name + ": time " + time + " -> " + path.getTime());
            if (!route.get("points").equals(pointsToJson(path.getPoints())))
                differences.add(name + ": points changed (" + route.get("points").size() + " -> " + path.getPoints().size() + " points)");
            if (!route.get("instructions").equals(instructionsToJson(path)))
                differences.add(name + ": instructions changed (" + route.get("instructions").size() + " -> " + path.getInstructions().size() + " instructions)");
        }
        assertTrue(differences.isEmpty(), "Routes changed:\n" + String.join("\n", differences));
    }

    private static ResponsePath calculate(JsonNode route) {
        String name = route.get("name").asText();
        String profile = route.get("profile").asText();
        boolean ch = route.get("ch").asBoolean();
        assertTrue(PROFILES.contains(profile), name + ": unknown profile " + profile);
        List<GHPoint> waypoints = new ArrayList<>();
        for (JsonNode p : route.get("waypoints"))
            waypoints.add(new GHPoint(p.get(0).asDouble(), p.get(1).asDouble()));
        GHRequest request = new GHRequest(waypoints).setProfile(profile).setSnapPreventions(SNAP_PREVENTIONS);
        request.putHint(Parameters.CH.DISABLE, !ch);
        GHResponse response = hopper.route(request);
        assertFalse(response.hasErrors(), name + ": " + response.getErrors());
        ResponsePath path = response.getBest();
        // CH algorithms are named like "dijkstrabi|ch" or "astarbi|ch|edge_based|no_sod", the others like "astarbi|beeline"
        assertEquals(ch, path.getDebugInfo().contains("|ch"), name + ": CH used must be " + ch + ", debug info: " + path.getDebugInfo());
        return path;
    }

    private static ArrayNode pointsToJson(PointList points) throws IOException {
        ArrayNode array = MAPPER.createArrayNode();
        for (int i = 0; i < points.size(); i++)
            array.addArray().add(round(points.getLat(i), 1e6)).add(round(points.getLon(i), 1e6)).add(round(points.getEle(i), 100));
        // parse again so that the number types equal those of the file
        return (ArrayNode) MAPPER.readTree(array.toString());
    }

    private static ArrayNode instructionsToJson(ResponsePath path) {
        ArrayNode array = MAPPER.createArrayNode();
        for (Instruction instruction : path.getInstructions())
            array.add(instruction.getSign() + " " + instruction.getName());
        return array;
    }

    private static double round(double value, double factor) {
        return Math.round(value * factor) / factor;
    }

    private static void record(JsonNode routes) throws IOException {
        List<String> lines = new ArrayList<>();
        for (JsonNode node : routes) {
            ObjectNode route = (ObjectNode) node;
            ResponsePath path = calculate(route);
            route.put("distance", round(path.getDistance(), 1000));
            route.put("weight", round(path.getRouteWeight(), 1000));
            route.put("time", path.getTime());
            route.set("instructions", instructionsToJson(path));
            route.set("points", pointsToJson(path.getPoints()));
            lines.add(MAPPER.writeValueAsString(route));
        }
        // one route per line, so that a diff shows exactly which routes changed
        Files.writeString(ROUTES, "[\n" + String.join(",\n", lines) + "\n]\n");
    }
}
