// Offline light baker for the Super Orto miniature. The input is generated
// locally by geometry.mjs.
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <numeric>
#include <omp.h>
#include <vector>

using namespace std;
struct Vec {
  float x, y, z;
  float operator[](int a) const { return a == 0 ? x : a == 1 ? y : z; }
  Vec operator+(Vec r) const { return {x + r.x, y + r.y, z + r.z}; }
  Vec operator-(Vec r) const { return {x - r.x, y - r.y, z - r.z}; }
  Vec operator*(Vec r) const { return {x * r.x, y * r.y, z * r.z}; }
  Vec operator*(float s) const { return {x * s, y * s, z * s}; }
  float dot(Vec v) const { return x * v.x + y * v.y + z * v.z; }
  float len2() const { return dot(*this); }
  Vec unit() const { return *this * (1.f / sqrtf(max(1.e-20f, len2()))); }
  Vec cross(Vec b) const {
    return {y * b.z - b.y * z, z * b.x - b.z * x, x * b.y - b.x * y};
  }
  Vec inv() const {
    return {1.f / (x + 1e-14f), 1.f / (y + 1e-14f), 1.f / (z + 1e-14f)};
  }
};
const Vec up{0, 1, 0}, rightv{1, 0, 0}, white{1, 1, 1};
inline Vec low(Vec a, Vec b) {
  return {min(a.x, b.x), min(a.y, b.y), min(a.z, b.z)};
}
inline Vec high(Vec a, Vec b) {
  return {max(a.x, b.x), max(a.y, b.y), max(a.z, b.z)};
}
inline float sat(float x) { return min(1.f, max(0.f, x)); }
struct Vertex {
  Vec p, n, rgb;
  float material, room;
};
struct Source {
  Vec p, rgb;
  float power, radius, day;
};
struct Sample {
  Vec day, night;
  float sky;
};
struct Ray {
  Vec start, dir, inv;
  Ray(Vec s, Vec d) : start(s), dir(d), inv(d.inv()) {}
};
struct Tri {
  Vec a, ab, ac, centre;
  uint32_t surface;
};
struct Box {
  Vec lo{1e8f, 1e8f, 1e8f}, hi{-1e8f, -1e8f, -1e8f};
  void add(Vec p) {
    lo = low(lo, p);
    hi = high(hi, p);
  }
  inline bool intersects(const Ray &r, float distance) const {
    const auto a = (lo - r.start) * r.inv, b = (hi - r.start) * r.inv;
    const auto t = low(a, b), u = high(a, b);
    return min(min(u.x, u.y), min(u.z, distance)) >=
           max(max(t.x, t.y), max(t.z, 0.f));
  }
};
struct Node {
  Box box;
  int offset, count, axis, other;
};
vector<Vertex> vertices;
vector<Source> lights;
vector<Tri> triangles;
vector<Node> nodes;
int build(int i, int j) {
  const int id = nodes.size();
  nodes.emplace_back();
  Box bounds, centres;
  for (int k = i; k < j; k++) {
    const auto &t = triangles[k];
    bounds.add(t.a);
    bounds.add(t.a + t.ab);
    bounds.add(t.a + t.ac);
    centres.add(t.centre);
  }
  Node n{bounds, i, j - i, 0, 0};
  Vec d = centres.hi - centres.lo;
  if (j - i > 6) {
    n.axis = d.x > d.y ? (d.x > d.z ? 0 : 2) : (d.y > d.z ? 1 : 2);
    int mid = (i + j) / 2;
    nth_element(triangles.begin() + i, triangles.begin() + mid,
                triangles.begin() + j,
                [axis = n.axis](const Tri &a, const Tri &b) {
                  return a.centre[axis] < b.centre[axis];
                });
    n.count = 0;
    n.offset = build(i, mid);
    n.other = build(mid, j);
  }
  nodes[id] = n;
  return id;
}
// Nearest hit for ambient bounce, first blocker for finite light sources.
template <bool any> inline int trace(Vec p, Vec d, float &distance) {
  Ray ray(p, d);
  int stack[48], size = 1, hit = -1;
  stack[0] = 0;
  while (size) {
    auto &node = nodes[stack[--size]];
    if (!node.box.intersects(ray, distance))
      continue;
    if (!node.count) {
      const bool positive = d[node.axis] > 0;
      stack[size++] = positive ? node.other : node.offset;
      stack[size++] = positive ? node.offset : node.other;
      continue;
    }
    for (int i = node.offset; i < node.offset + node.count; i++) {
      const auto &f = triangles[i];
      const Vec u = d.cross(f.ac);
      float det = f.ab.dot(u);
      if (abs(det) < 1.e-11f)
        continue;
      const Vec w = p - f.a;
      float a = w.dot(u) / det;
      if (a < 0 || a > 1)
        continue;
      const Vec v = w.cross(f.ab);
      float b = d.dot(v) / det;
      if (b < 0 || a + b > 1)
        continue;
      const float t = f.ac.dot(v) / det;
      if (t > 0.00015f && t < distance) {
        distance = t;
        hit = f.surface;
        if (any)
          return hit;
      }
    }
  }
  return hit;
}
float open(Vec p, Vec d, float reach) {
  return trace<true>(p, d, reach) < 0 ? 1.f : 0.f;
}
struct Frame {
  Vec n, x, y;
  Frame(Vec normal) : n(normal) {
    x = n.cross(abs(n.y) > .82f ? rightv : up).unit();
    y = x.cross(n);
  }
  Vec by(Vec local) const { return x * local.x + y * local.y + n * local.z; }
};
int quality = 0;
vector<Vec> directions, disc, penumbra;
void samples() {
  const int count = quality == 0 ? 12 : quality == 1 ? 54 : 152;
  for (int k = 0; k < count; k++) {
    const float f = (k + .5f) / count, r = sqrtf(f), theta = k * 2.39996323f;
    directions.push_back({r * cosf(theta), r * sinf(theta), sqrtf(1 - f)});
  }
  const Vec sun = Vec{.83f, .78f, -.5f}.unit();
  const Frame disk(sun);
  const int countSun = quality == 0 ? 3 : quality == 1 ? 15 : 35;
  for (int k = 0; k < countSun; k++) {
    const float a = k * 2.39996323f, r = sqrtf((k + .25f) / countSun);
    const Vec offset = {cosf(a) * r, sinf(a) * r, 0};
    disc.push_back((sun + disk.by(offset) * .128f).unit());
    if (k < (quality == 0 ? 1 : quality == 1 ? 4 : 9))
      penumbra.push_back(offset * 1.95f);
  }
}
Sample illuminate(int i) {
  const auto &vertex = vertices[i];
  const Vec n = vertex.n.unit(), p = vertex.p + n * .0014f, c = vertex.rgb;
  const int mat = vertex.material;
  if (mat == 9 || mat == 16)
    return {c, c, 1};
  if (mat == 3)
    return {{1.35f, 1.19f, .88f}, {2.f, 1.21f, .54f}, 1};
  if (mat == 4)
    return {c * .82f + Vec{.03f, .06f, .11f}, c * 1.5f + Vec{.03f, .055f, .12f},
            1};
  if (mat == 10)
    return {c * .96f + Vec{.15f, .23f, .27f}, c * 1.9f + Vec{.13f, .25f, .37f},
            1};
  if (mat == 12)
    return {c * .9f + Vec{.41f, .39f, .35f}, c * 2 + Vec{.3f, .21f, .09f}, 1};
  const Frame frame(n);
  Vec ambient{}, late{};
  float sky = 0;
  for (const auto &ray : directions) {
    const Vec d = frame.by(ray);
    float path = 6.f;
    const int hit = trace<false>(p, d, path);
    float weight = sat(d.y * .54f + .5f);
    const Vec env =
        Vec{.47f, .46f, .48f} * (1 - weight) + Vec{.82f, .91f, 1.1f} * weight;
    const Vec evening = Vec{.052f, .043f, .078f} * (1 - weight) +
                        Vec{.105f, .186f, .43f} * weight;
    if (hit < 0) {
      sky += 1;
      ambient = ambient + env;
      late = late + evening;
    } else {
      const auto &surface = vertices[hit];
      const float light = sat(path * .32f);
      sky += light;
      const Vec neighbour = surface.rgb;
      const Vec diffuse = neighbour * (.18f + .13f * sat(surface.n.y)) +
                          Vec{.064f, .078f, .12f};
      ambient = ambient + diffuse * (1 - light) + env * light;
      late = late +
             (neighbour * Vec{.056f, .048f, .068f} + Vec{.012f, .02f, .046f}) *
                 (1 - light) +
             evening * light;
    }
  }
  float invSamples = 1.f / directions.size();
  ambient = ambient * invSamples;
  late = late * invSamples;
  sky *= invSamples;
  float sunlight = 0;
  for (const auto &d : disc)
    if (n.dot(d) > 0)
      sunlight += n.dot(d) * open(p, d, 16);
  sunlight /= disc.size();
  ambient = ambient + Vec{1.07f, .878f, .64f} * sunlight;
  late = late + Vec{.068f, .085f, .19f} * sunlight;
  for (const auto &l : lights) {
    auto delta = l.p - p;
    const float sq = delta.len2();
    if (sq > l.power * 20.f || n.dot(delta) < .0f)
      continue;
    const float len = sqrtf(sq);
    const Vec d = delta * (1.f / max(len, .00001f));
    const Frame lf(d);
    float visible = 0;
    for (auto o : penumbra) {
      Vec offset = delta + lf.by(o) * l.radius;
      visible += open(p, offset.unit(), sqrtf(offset.len2()) - .018f);
    }
    visible /= penumbra.size();
    const float brightness =
        l.power * (.12f + .88f * sat(n.dot(d))) / (.14f + sq);
    Vec color = l.rgb * (brightness * (.1f + .9f * visible) *
                         sat((l.power * 20.f - sq) / (l.power * 8.f)));
    late = late + color;
    ambient = ambient + color * l.day;
  }
  return {c * ambient, c * late, sky};
}
int main(int argc, char **argv) {
  if (argc != 4)
    return 1;
  quality = atoi(argv[3]);
  auto start = chrono::steady_clock::now();
  FILE *input = fopen(argv[1], "rb");
  if (!input)
    return 2;
  uint32_t header[4];
  if (fread(header, sizeof(header), 1, input) != 1)
    return 3;
  vertices.resize(header[0]);
  lights.resize(header[3]);
  vector<uint32_t> indices(header[1] + header[2]);
  if (fread(vertices.data(), sizeof(Vertex), vertices.size(), input) !=
          vertices.size() ||
      fread(indices.data(), 4, indices.size(), input) != indices.size() ||
      fread(lights.data(), sizeof(Source), lights.size(), input) !=
          lights.size())
    return 4;
  fclose(input);
  for (unsigned i = 0; i < header[1]; i += 3) {
    const auto &a = vertices[indices[i]];
    const auto b = vertices[indices[i + 1]].p, c = vertices[indices[i + 2]].p;
    const int mat = a.material;
    if (mat == 3 || mat == 8 || mat == 9 || mat == 16 || mat == 18)
      continue;
    triangles.push_back(
        {a.p, b - a.p, c - a.p, (a.p + b + c) * (1.f / 3), indices[i]});
  }
  if (triangles.empty())
    return 5;
  build(0, triangles.size());
  samples();
  vector<Sample> result(vertices.size());
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < (int)vertices.size(); i++)
    result[i] = illuminate(i);
  FILE *output = fopen(argv[2], "wb");
  if (!output)
    return 6;
  auto written = fwrite(result.data(), sizeof(Sample), result.size(), output);
  fclose(output);
  printf("Éclairage · %zu triangles · %zu sommets · %d fils · %.2f s\n",
         triangles.size(), vertices.size(), omp_get_max_threads(),
         chrono::duration<double>(chrono::steady_clock::now() - start).count());
  return written == result.size() ? 0 : 7;
}
